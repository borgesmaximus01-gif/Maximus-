import { z } from "zod";

/**
 * Fila persistente de tarefas no servidor (B-05). O estado é um único documento versionado guardado por um `Armazem`
 * (Vercel Blob em produção, memória nos testes). Garantias:
 * - idempotência: a mesma `chave` não cria duas tarefas;
 * - lease: quem pega uma tarefa a segura por um prazo; se não terminar, ela volta à fila (recuperação de falhas);
 * - tentativas limitadas com espera crescente, depois "falhou" (sem loop infinito);
 * - tamanho limitado (a fila não cresce sem teto).
 * Limite honesto: sem transação no Blob, duas escritas simultâneas podem se sobrepor; a `versao` detecta isso e a
 * operação é repetida algumas vezes. Para o uso de um dono só, isso basta; não é uma fila de alta concorrência.
 */
export const ESTADOS = ["pendente", "executando", "concluida", "falhou"] as const;
export const Tarefa = z.object({
  id: z.string().max(40),
  chave: z.string().min(1).max(80),
  tipo: z.string().min(1).max(40),
  agente: z.string().max(20).optional(),
  carga: z.string().max(4000),
  estado: z.enum(ESTADOS),
  tentativas: z.number().int().min(0),
  maxTentativas: z.number().int().min(1).max(8),
  /** só pode ser pega a partir deste instante (espera entre tentativas) */
  naoAntes: z.number().int().min(0),
  /** fim do lease de quem está executando */
  leaseAte: z.number().int().min(0).optional(),
  criada: z.number().int().min(0),
  atualizada: z.number().int().min(0),
  resultado: z.string().max(4000).optional(),
  erro: z.string().max(300).optional(),
}).strict();
export type Tarefa = z.infer<typeof Tarefa>;
export const Documento = z.object({ v: z.literal(1), versao: z.number().int().min(0), tarefas: z.array(Tarefa).max(200) }).strict();
export type Documento = z.infer<typeof Documento>;

export interface Armazem {
  ler(): Promise<Documento>;
  /** grava só se a versão no armazém ainda for `esperada`; devolve false se mudou */
  gravar(doc: Documento, esperada: number): Promise<boolean>;
}

export const LIMITE_TAREFAS = 200;
export const LEASE_PADRAO_MS = 120_000;
const espera = (tentativa: number) => Math.min(15 * 60_000, 5_000 * 2 ** (tentativa - 1));

export class Fila {
  constructor(private arm: Armazem, private agora: () => number = Date.now, private novoId: () => string = () => crypto.randomUUID().slice(0, 36)) {}

  private async mudar<T>(fn: (d: Documento) => T): Promise<T> {
    for (let i = 0; i < 4; i++) {
      const d = await this.arm.ler();
      const copia: Documento = structuredClone(d);
      const r = fn(copia);
      copia.versao = d.versao + 1;
      if (await this.arm.gravar(copia, d.versao)) return r;
    }
    throw new Error("A fila mudou em outro lugar; tente de novo.");
  }

  async listar(): Promise<Tarefa[]> {
    return (await this.arm.ler()).tarefas;
  }

  /** Cria a tarefa, ou devolve a que já existe com a mesma chave (idempotente). */
  async enfileirar(p: { chave: string; tipo: string; carga: string; agente?: string; maxTentativas?: number }): Promise<{ tarefa: Tarefa; nova: boolean }> {
    const t0 = this.agora();
    return this.mudar((d) => {
      const ja = d.tarefas.find((t) => t.chave === p.chave);
      if (ja) return { tarefa: ja, nova: false };
      // abre espaço descartando as mais antigas já terminadas; se só há ativas, recusa
      while (d.tarefas.length >= LIMITE_TAREFAS) {
        const i = d.tarefas.findIndex((t) => t.estado === "concluida" || t.estado === "falhou");
        if (i < 0) throw new Error("Fila cheia de tarefas ativas.");
        d.tarefas.splice(i, 1);
      }
      const tarefa = Tarefa.parse({ id: this.novoId(), chave: p.chave, tipo: p.tipo, carga: p.carga.slice(0, 4000), ...(p.agente ? { agente: p.agente } : {}), estado: "pendente", tentativas: 0, maxTentativas: p.maxTentativas ?? 3, naoAntes: 0, criada: t0, atualizada: t0 });
      d.tarefas.push(tarefa);
      return { tarefa, nova: true };
    });
  }

  /** Pega a próxima tarefa pronta (pendente, ou com lease vencido) e a segura por `leaseMs`. */
  async pegar(leaseMs = LEASE_PADRAO_MS): Promise<Tarefa | null> {
    const t0 = this.agora();
    return this.mudar((d) => {
      const alvo = d.tarefas.find((t) => (t.estado === "pendente" && t.naoAntes <= t0) || (t.estado === "executando" && (t.leaseAte ?? 0) <= t0));
      if (!alvo) return null;
      if (alvo.tentativas >= alvo.maxTentativas) {
        Object.assign(alvo, { estado: "falhou", erro: "tentativas esgotadas", atualizada: t0, leaseAte: undefined });
        return null;
      }
      Object.assign(alvo, { estado: "executando", tentativas: alvo.tentativas + 1, leaseAte: t0 + leaseMs, atualizada: t0 });
      return { ...alvo };
    });
  }

  async concluir(id: string, resultado: string): Promise<boolean> {
    const t0 = this.agora();
    return this.mudar((d) => {
      const t = d.tarefas.find((x) => x.id === id);
      if (!t || t.estado !== "executando") return false;
      Object.assign(t, { estado: "concluida", resultado: resultado.slice(0, 4000), atualizada: t0, leaseAte: undefined });
      return true;
    });
  }

  /** Falha: volta à fila com espera crescente, ou encerra como "falhou" ao esgotar as tentativas. */
  async falhar(id: string, motivo: string): Promise<Tarefa | null> {
    const t0 = this.agora();
    return this.mudar((d) => {
      const t = d.tarefas.find((x) => x.id === id);
      if (!t || t.estado !== "executando") return null;
      const fim = t.tentativas >= t.maxTentativas;
      Object.assign(t, fim ? { estado: "falhou", erro: motivo.slice(0, 300) } : { estado: "pendente", naoAntes: t0 + espera(t.tentativas), erro: motivo.slice(0, 300) }, { atualizada: t0, leaseAte: undefined });
      return { ...t };
    });
  }
}

export const documentoVazio = (): Documento => ({ v: 1, versao: 0, tarefas: [] });

/** Armazém em memória (testes e modo sem Blob). */
export class ArmazemMemoria implements Armazem {
  private doc: Documento = documentoVazio();
  async ler() { return structuredClone(this.doc); }
  async gravar(doc: Documento, esperada: number) {
    if (this.doc.versao !== esperada) return false;
    this.doc = structuredClone(doc);
    return true;
  }
}
