import type { Resultado } from "./sandbox";
import type { SaidaTerminal } from "./terminal";

/**
 * Cliente do worker de execução. Cada chamada tem prazo: se o código não terminar (laço infinito), o worker é encerrado à força
 * e recriado. Variáveis do REPL se perdem nesse caso; os arquivos, também (ficam só na memória do worker), e isso é dito ao usuário.
 */
export type Item = { nome: string; pasta: boolean; bytes: number };
export class ExecCliente {
  private w: Worker | null = null;
  private n = 0;
  private pend = new Map<number, { ok: (v: Record<string, unknown>) => void; ko: (e: Error) => void; t: ReturnType<typeof setTimeout> }>();
  constructor(private prazoMs = 20_000, private carregamentoMs = 90_000) {}

  private criar(): Worker {
    const w = new Worker("/pyodide/exec.worker.mjs", { type: "module" });
    w.onmessage = (e: MessageEvent<{ id: number } & Record<string, unknown>>) => {
      const p = this.pend.get(e.data.id);
      if (!p) return;
      clearTimeout(p.t); this.pend.delete(e.data.id);
      if (e.data.ok === false) p.ko(new Error(String(e.data.erro ?? "falha"))); else p.ok(e.data);
    };
    w.onerror = () => this.derrubar("O ambiente de execução falhou ao carregar.");
    return w;
  }
  private derrubar(motivo: string) {
    this.w?.terminate(); this.w = null;
    for (const [, p] of this.pend) { clearTimeout(p.t); p.ko(new Error(motivo)); }
    this.pend.clear();
  }
  private chamar(op: string, arg?: string, texto?: string): Promise<Record<string, unknown>> {
    this.w ??= this.criar();
    const id = ++this.n;
    const pronto = this.pronto;
    return new Promise((ok, ko) => {
      const t = setTimeout(() => { this.pronto = false; this.derrubar(`Tempo esgotado (${Math.round((pronto ? this.prazoMs : this.carregamentoMs) / 1000)}s): a execução foi interrompida e o ambiente reiniciado (variáveis e arquivos foram perdidos).`); }, pronto ? this.prazoMs : this.carregamentoMs);
      this.pend.set(id, { ok: (v) => { this.pronto = true; ok(v); }, ko, t });
      this.w!.postMessage({ id, op, arg, texto });
    });
  }
  pronto = false;
  async executar(codigo: string): Promise<Resultado> { return (await this.chamar("run", codigo)).r as Resultado; }
  async terminal(linha: string): Promise<SaidaTerminal & { cwd: string }> { const d = await this.chamar("sh", linha); return { ...(d.r as SaidaTerminal), cwd: String(d.cwd) }; }
  async listar(dir = "."): Promise<Item[]> { return (await this.chamar("ls", dir)).r as Item[]; }
  async ler(p: string): Promise<string> { return String((await this.chamar("cat", p)).r); }
  async gravar(p: string, t: string) { await this.chamar("write", p, t); }
  async apagar(p: string) { await this.chamar("rm", p); }
  async variaveis(): Promise<string[]> { return (await this.chamar("vars")).r as string[]; }
  async reiniciar() { await this.chamar("reset"); }
  encerrar() { this.derrubar("Encerrado."); this.pronto = false; }
}

/** Um único ambiente por aba, compartilhado pelo painel de execução e pelo orquestrador (o mesmo REPL e os mesmos arquivos). */
let unico: ExecCliente | null = null;
export const execCompartilhado = (): ExecCliente => (unico ??= new ExecCliente());
