import { PROVEDORES, ErroProvedor } from "../cerebroia";
import { conselhoDosCabecalhos, cerebroUnico } from "../conselho";
import { conversarUmaVez } from "../llmstream";
import { baseDoProvedor, extraDoEsforco, provedoresDisponiveis, rotear, type Orcamento, type Papel, type Provedor, type Rota, SaudeModelos } from "./modelos";
import type { Traces } from "./traces";

/**
 * Ponte entre o núcleo e os modelos: recebe "preciso de um modelo para PAPEL com esta complexidade", pede a cadeia ao roteador
 * e tenta um a um, registrando saúde e traces de cada tentativa. Quem chama não sabe nem precisa saber qual modelo respondeu.
 */
export type Msg = { role: "system" | "user" | "assistant"; content: string };
export type ChamadaLlm = { papel: Papel; mensagens: Msg[]; complexidade: number; maxTokens?: number; precisaFerramentas?: boolean; run?: string };
export type RespostaLlm = { texto: string; modelo: string; ms: number; tentativas: number };

export interface Llm {
  /** há pelo menos um modelo utilizável (chave + permitido) */
  readonly ativo: boolean;
  chamar(c: ChamadaLlm, signal?: AbortSignal): Promise<RespostaLlm>;
  /** a rota que seria usada agora, sem chamar nada (para explicar a decisão) */
  rota(papel: Papel, complexidade: number, precisaFerramentas?: boolean): Rota;
}

export class ErroSemModelo extends Error {
  constructor(msg = "Nenhum modelo de IA está disponível agora.") {
    super(msg);
  }
}

export type OpcoesLlm = {
  chaves: Partial<Record<Provedor, string>>;
  saude?: SaudeModelos;
  ajustes?: Record<string, number>;
  orcamento?: Orcamento;
  permitirPago?: boolean;
  traces?: Traces;
  /** só para testes: troca o endereço de um provedor (as rotas nunca passam isto) */
  bases?: Partial<Record<Provedor, string>>;
  /** teto de chamadas ao modelo por trabalho (protege o limite grátis e o custo) */
  limiteChamadas?: number;
  agora?: () => number;
};

const PRAZO: Record<Papel, number> = { classificar: 20_000, resumir: 25_000, verificar: 25_000, planejar: 45_000, executar: 60_000, sintetizar: 60_000 };

export class LlmRoteado implements Llm {
  readonly saude: SaudeModelos;
  chamadas = 0;
  constructor(private o: OpcoesLlm) {
    this.saude = o.saude ?? new SaudeModelos();
  }

  private agora = () => this.o.agora?.() ?? Date.now();

  private pedidoRota(papel: Papel, complexidade: number, precisaFerramentas?: boolean) {
    return { papel, complexidade, precisaFerramentas, orcamento: this.o.orcamento, permitirPago: this.o.permitirPago, provedores: provedoresDisponiveis(this.o.chaves), saude: this.saude, ajustes: this.o.ajustes, agora: this.agora() };
  }

  get ativo() {
    return rotear({ ...this.pedidoRota("executar", 0.5), max: 1 }).cadeia.length > 0;
  }

  rota(papel: Papel, complexidade: number, precisaFerramentas?: boolean): Rota {
    return rotear(this.pedidoRota(papel, complexidade, precisaFerramentas));
  }

  async chamar(c: ChamadaLlm, signal?: AbortSignal): Promise<RespostaLlm> {
    if (this.o.limiteChamadas !== undefined && this.chamadas >= this.o.limiteChamadas) throw new ErroSemModelo("O limite de chamadas ao modelo deste trabalho foi atingido.");
    const rota = this.rota(c.papel, c.complexidade, c.precisaFerramentas);
    if (!rota.cadeia.length) throw new ErroSemModelo();
    let tentativas = 0;
    let ultimo: unknown;
    for (const e of rota.cadeia) {
      if (signal?.aborted) throw new ErroSemModelo("Cancelado.");
      const m = e.perfil;
      const chave = this.o.chaves[m.provedor];
      if (!chave) continue;
      tentativas++;
      this.chamadas++;
      const ini = this.agora();
      const ctrl = new AbortController();
      const parar = () => ctrl.abort();
      signal?.addEventListener("abort", parar, { once: true });
      const prazo = setTimeout(parar, PRAZO[c.papel]);
      try {
        const base = this.o.bases?.[m.provedor] ?? baseDoProvedor(m.provedor);
        // modelos que raciocinam gastam parte do teto pensando: dá folga
        const teto = (c.maxTokens ?? 1200) * (m.raciocinio ? 3 : 1);
        const texto = (await conversarUmaVez(chave, c.mensagens, ctrl.signal, teto, 6000, { base, model: m.modelo, extra: extraDoEsforco(m, rota.esforco) })).trim();
        if (!texto) throw new ErroProvedor(502);
        const ms = this.agora() - ini;
        this.saude.registrar(m.id, { ok: true, ms, agora: this.agora() });
        this.o.traces?.registrar({ run: c.run, tipo: "modelo", alvo: m.id, papel: c.papel, ok: true, ms });
        return { texto, modelo: m.id, ms, tentativas };
      } catch (err) {
        ultimo = err;
        const ms = this.agora() - ini;
        const status = err instanceof ErroProvedor ? err.status : 0;
        this.saude.registrar(m.id, { ok: false, ms, status, agora: this.agora() });
        this.o.traces?.registrar({ run: c.run, tipo: "modelo", alvo: m.id, papel: c.papel, ok: false, ms, status, erro: err instanceof ErroProvedor ? `http ${status}` : ctrl.signal.aborted ? "tempo esgotado" : "falha de rede" });
        if (signal?.aborted) throw new ErroSemModelo("Cancelado.");
      } finally {
        clearTimeout(prazo);
        signal?.removeEventListener("abort", parar);
      }
    }
    throw ultimo instanceof ErroProvedor ? ultimo : new ErroSemModelo("Todos os modelos disponíveis falharam.");
  }
}

/** Sem nenhum modelo: o núcleo segue com o motor local. */
export const SEM_LLM: Llm = {
  ativo: false,
  async chamar() {
    throw new ErroSemModelo();
  },
  rota: () => ({ cadeia: [], esforco: "low", descartados: [] }),
};

/* ---------------------------------------------------------------------------------------------- chaves do pedido */
/** Chaves por provedor a partir dos cabeçalhos do pedido (conselho ou cérebro único) e do ambiente do servidor (gateway). */
export function chavesDoPedido(h: Headers, env: Record<string, string | undefined> = process.env): { chaves: Partial<Record<Provedor, string>>; invalido: boolean } {
  const chaves: Partial<Record<Provedor, string>> = {};
  const provPorBase = (base: string) => (Object.keys(PROVEDORES) as (keyof typeof PROVEDORES)[]).find((p) => PROVEDORES[p].base === base);
  const cons = conselhoDosCabecalhos(h);
  if (cons === "invalido") return { chaves, invalido: true };
  if (cons) {
    for (const v of cons.vozes) {
      const p = provPorBase(v.cfg.base);
      if (p) chaves[p] = v.key;
    }
  } else {
    const un = cerebroUnico(h);
    if (un === "invalido") return { chaves, invalido: true };
    if (un?.proprio) {
      const p = provPorBase(un.cfg.base);
      if (p) chaves[p] = un.key;
    }
  }
  if (env.AI_GATEWAY_API_KEY) chaves.gateway = env.AI_GATEWAY_API_KEY;
  return { chaves, invalido: false };
}
