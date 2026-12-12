import fs from "node:fs";
import path from "node:path";
import { lerExperiencia, type Experiencia } from "../cognicao/experiencias";
import { Config, Controle, Estado, Tarefa } from "./tipos";
import { abrir, encadear, selar, verificar, type Corpo, type Entrada, type Rascunho } from "./log";

/**
 * Armazém em arquivos (a pasta é a branch `ciclo-dados` no GitHub Actions). Tudo é texto simples e versionado:
 *  estado.json, config.json, tarefas.json, controle.json, logs/AAAA-MM-DD.ndjson, logs/agentes/<id>.ndjson,
 *  memoria/<id>.md, material/*.md, contexto.md
 * Modo: "selado" (com chave; log, tarefas e memória cifrados) ou "aberto" (só se o dono liberar).
 */
export type ModoCorpo = "selado" | "aberto";
const PREFIXO = "SEL1:";

const ler = (f: string) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8") : null);
const lerJson = (f: string) => {
  const t = ler(f);
  return t ? JSON.parse(t) : {};
};
/** Escrita atômica: arquivo temporário e renomeação, para um corte no meio não deixar JSON pela metade. */
function gravar(f: string, t: string) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, t);
  fs.renameSync(tmp, f);
}

export class Armazem {
  estado: Estado;
  constructor(readonly dir: string, readonly chave?: Uint8Array, readonly aberto = false) {
    // O repositório é público: sem chave de selagem, só com liberação explícita do dono o conteúdo é gravado em texto aberto.
    if (!chave && !aberto) throw new Error("Defina MAXIMUS_CICLO_CHAVE (64 hex, recomendado) ou MAXIMUS_CICLO_ABERTO=1: o conteúdo dos agentes não é gravado em texto aberto sem liberação.");
    fs.mkdirSync(dir, { recursive: true });
    this.estado = Estado.parse(lerJson(path.join(dir, "estado.json")));
  }
  get modo(): ModoCorpo {
    return this.chave ? "selado" : "aberto";
  }
  private p = (...x: string[]) => path.join(this.dir, ...x);
  /** Lê um arquivo de conteúdo; se estiver selado e houver chave, abre. */
  private lerArq(f: string): string | null {
    const t = ler(f);
    if (t === null || !t.startsWith(PREFIXO)) return t;
    if (!this.chave) throw new Error(`${path.basename(f)} está selado e não há MAXIMUS_CICLO_CHAVE`);
    return (abrir(t.slice(PREFIXO.length).trim(), this.chave) as { t: string }).t;
  }
  /** Grava um arquivo de conteúdo; com chave, sempre selado. */
  private gravarArq(f: string, t: string) {
    gravar(f, this.chave ? PREFIXO + selar({ t }, this.chave) + "\n" : t);
  }
  selarArquivo(f: string) {
    const t = this.lerArq(f);
    if (t === null) throw new Error("arquivo não existe");
    this.gravarArq(f, t);
  }

  config = () => Config.parse(lerJson(this.p("config.json")));
  tarefas = (): Tarefa[] => (JSON.parse(this.lerArq(this.p("tarefas.json")) ?? "{}").tarefas ?? []).map((t: unknown) => Tarefa.parse(t));
  salvarTarefas(t: Tarefa[]) {
    this.gravarArq(this.p("tarefas.json"), JSON.stringify({ tarefas: t }, null, 1));
  }
  /** Biblioteca de experiências (tarefas que terminaram, com sucesso ou reprovadas). Entradas fora do formato são descartadas. */
  experiencias = (): Experiencia[] => ((JSON.parse(this.lerArq(this.p("experiencias.json")) ?? "{}").experiencias ?? []) as unknown[]).map(lerExperiencia).filter((e): e is Experiencia => e !== null);
  salvarExperiencias(e: Experiencia[]) {
    this.gravarArq(this.p("experiencias.json"), JSON.stringify({ experiencias: e }, null, 1));
  }
  controleLocal = () => Controle.parse(lerJson(this.p("controle.json")));
  contexto = () => (this.lerArq(this.p("contexto.md")) ?? "").slice(0, 3000);
  salvarEstado() {
    gravar(this.p("estado.json"), JSON.stringify(this.estado, null, 1));
  }

  /** Acrescenta uma entrada à corrente e ao arquivo do dia e do agente. */
  anexar(r: Rascunho, corpo: Corpo | undefined, agora: Date): Entrada {
    const c = corpo && this.modo === "selado" ? { selado: selar(corpo, this.chave!) } : corpo && this.modo === "aberto" ? { aberto: corpo } : undefined;
    const e = encadear(r, { seq: this.estado.seq, hash: this.estado.hash }, agora.toISOString(), c);
    const linha = JSON.stringify(e) + "\n";
    fs.mkdirSync(this.p("logs", "agentes"), { recursive: true });
    fs.appendFileSync(this.p("logs", `${e.ts.slice(0, 10)}.ndjson`), linha);
    fs.appendFileSync(this.p("logs", "agentes", `${e.agente}.ndjson`), linha);
    this.estado.seq = e.seq;
    this.estado.hash = e.hash;
    this.salvarEstado();
    return e;
  }

  private lerLinhas(f: string): Entrada[] {
    return (ler(f) ?? "").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Entrada);
  }
  todosLogs(): Entrada[] {
    const d = this.p("logs");
    if (!fs.existsSync(d)) return [];
    return fs.readdirSync(d).filter((f) => f.endsWith(".ndjson")).sort().flatMap((f) => this.lerLinhas(path.join(d, f))).sort((a, b) => a.seq - b.seq);
  }
  logsDoAgente(id: string, desde?: Date): Entrada[] {
    return this.lerLinhas(this.p("logs", "agentes", `${id}.ndjson`)).filter((e) => !desde || new Date(e.ts) >= desde);
  }
  /** Confere a corrente inteira e se a ponta bate com o estado. */
  verificar() {
    const todos = this.todosLogs();
    const r = verificar(todos);
    if (r.ok && todos.length && todos[todos.length - 1].hash !== this.estado.hash) return { ok: false as const, seq: this.estado.seq, motivo: "a ponta do log não bate com o estado" };
    return r;
  }
  corpoDe(e: Entrada): Corpo | undefined {
    if (e.corpo) return e.corpo;
    if (e.selado && this.chave) {
      try {
        return abrir(e.selado, this.chave) as Corpo;
      } catch {
        return undefined;
      }
    }
    return undefined;
  }

  memoria = (id: string) => this.lerArq(this.p("memoria", `${id}.md`)) ?? "";
  /** Memória por agente, isolada: cada agente só lê o próprio arquivo. Mantém só as últimas ~6000 letras. */
  anexarMemoria(id: string, bloco: string) {
    const novo = (this.memoria(id) + "\n" + bloco).trim().slice(-6000);
    this.gravarArq(this.p("memoria", `${id}.md`), novo + "\n");
  }
  material(): { nome: string; agente?: string; texto: string }[] {
    const d = this.p("material");
    if (!fs.existsSync(d)) return [];
    return fs.readdirSync(d).filter((f) => f.endsWith(".md")).sort().map((nome) => {
      const t = this.lerArq(path.join(d, nome)) ?? "";
      const m = /^agente:\s*([a-z0-9_-]+)\s*\n/i.exec(t);
      return { nome, agente: m?.[1].toLowerCase(), texto: m ? t.slice(m[0].length) : t };
    });
  }
}
