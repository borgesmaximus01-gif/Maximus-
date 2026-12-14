/**
 * Ambiente isolado de execução: Python (Pyodide, WebAssembly) com REPL persistente, arquivos e terminal.
 * O código roda no navegador do dono, num Worker sem DOM, sem localStorage e (no navegador) sem rede nem IndexedDB: a política de
 * segurança do site e a remoção dos globais perigosos no worker (ver exec.worker.ts) fecham as saídas. Não toca no computador do dono.
 * Este arquivo é o núcleo, independente de onde o Pyodide roda (worker no navegador, ou Node nos testes).
 */
export type PyFS = {
  readdir(p: string): string[];
  stat(p: string): { mode: number; size: number };
  isDir(mode: number): boolean;
  readFile(p: string, o?: { encoding?: "utf8" }): string | Uint8Array;
  writeFile(p: string, d: string | Uint8Array): void;
  mkdir(p: string): void;
  unlink(p: string): void;
  rmdir(p: string): void;
  rename(a: string, b: string): void;
  analyzePath(p: string): { exists: boolean };
  chdir?(p: string): void;
};
export type PyodideLike = {
  runPythonAsync(codigo: string, o?: { globals?: unknown }): Promise<unknown>;
  runPython(codigo: string): unknown;
  FS: PyFS;
  setStdout(o: { batched: (s: string) => void }): void;
  setStderr(o: { batched: (s: string) => void }): void;
  globals: { keys(): Iterable<string>; get(k: string): unknown };
  version: string;
};

export const RAIZ = "/home/pyodide/work";
export const LIMITES = { codigo: 40_000, saida: 20_000, arquivos: 200, bytesArquivo: 1_000_000, bytesTotal: 10_000_000 } as const;

export type Resultado = { ok: boolean; saida: string; erro?: string; valor?: string; ms: number; cortada: boolean };

/** Normaliza um caminho dentro da raiz. Recusa `..` que escapa e nomes estranhos. Caminhos relativos partem de `cwd`. */
export function caminhoSeguro(p: string, cwd = RAIZ): string {
  if (!p || p.length > 300 || /[\0\\]/.test(p)) throw new Error(`Caminho inválido: "${p.slice(0, 40)}"`);
  const partes = (p.startsWith("/") ? p : `${cwd}/${p}`).split("/");
  const out: string[] = [];
  for (const s of partes) {
    if (!s || s === ".") continue;
    if (s === "..") out.pop();
    else out.push(s);
  }
  const final = "/" + out.join("/");
  if (final !== RAIZ && !final.startsWith(RAIZ + "/")) throw new Error(`Acesso negado: só é permitido dentro de ${RAIZ}.`);
  return final;
}

const BLOQUEIO = `
import sys
for _m in ("js", "pyodide_js", "pyodide.ffi", "pyodide.http", "micropip", "ctypes", "_ctypes", "subprocess", "multiprocessing", "socket", "ssl", "webbrowser"):
    sys.modules[_m] = None
del _m
`;

export class Sandbox {
  private cortou = false;
  private buf: string[] = [];
  cwd = RAIZ;
  constructor(private py: PyodideLike) {
    this.garantirRaiz();
    py.setStdout({ batched: (s) => this.escrever(s) });
    py.setStderr({ batched: (s) => this.escrever(s) });
    py.runPython(BLOQUEIO);
    this.mudarDir(RAIZ);
  }
  private tam = 0;
  private escrever(s: string) {
    if (this.tam >= LIMITES.saida) return void (this.cortou = true);
    const resta = LIMITES.saida - this.tam;
    this.buf.push(s.length > resta ? ((this.cortou = true), s.slice(0, resta)) : s);
    this.tam += Math.min(s.length, resta);
  }
  private garantirRaiz() {
    let acum = "";
    for (const p of RAIZ.split("/").filter(Boolean)) { acum += "/" + p; if (!this.py.FS.analyzePath(acum).exists) this.py.FS.mkdir(acum); }
  }
  private mudarDir(p: string) {
    this.py.runPython(`import os\nos.chdir(${JSON.stringify(p)})`);
    this.cwd = p;
  }

  /** Executa código Python no REPL persistente: variáveis, funções e importações continuam na próxima chamada. */
  async executar(codigo: string, argv?: string[]): Promise<Resultado> {
    if (codigo.length > LIMITES.codigo) return { ok: false, saida: "", erro: `Código grande demais (máximo ${LIMITES.codigo} caracteres).`, ms: 0, cortada: false };
    this.buf = []; this.tam = 0; this.cortou = false;
    const t0 = Date.now();
    if (argv) this.py.runPython(`import sys\nsys.argv = ${JSON.stringify(argv)}`);
    try {
      const v = await this.py.runPythonAsync(codigo);
      const valor = v === undefined || v === null ? undefined : String(v).slice(0, 2000);
      return { ok: true, saida: this.buf.join(""), ...(valor !== undefined ? { valor } : {}), ms: Date.now() - t0, cortada: this.cortou };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // o traceback do Python vem inteiro; fica só a parte útil (sem o interior do Pyodide)
      const util = msg.split("\n").filter((l) => !/File "\/lib\/python|_pyodide\//.test(l) && !/^\s+\^+\s*$/.test(l)).join("\n").trim();
      return { ok: false, saida: this.buf.join(""), erro: util.slice(-3000), ms: Date.now() - t0, cortada: this.cortou };
    }
  }

  variaveis(): string[] {
    return [...this.py.globals.keys()].filter((k) => !k.startsWith("_") && !["sys", "os"].includes(k)).sort();
  }
  async reiniciar() {
    await this.py.runPythonAsync("for _k in [k for k in globals() if not k.startswith('_') and k not in ('sys','os')]:\n    del globals()[_k]");
  }

  /* ------------------------------------------------------------ arquivos */
  private emDisco(): { n: number; bytes: number } {
    let n = 0, bytes = 0;
    const anda = (d: string) => { for (const f of this.py.FS.readdir(d)) { if (f === "." || f === "..") continue; const p = `${d}/${f}`; const s = this.py.FS.stat(p); if (this.py.FS.isDir(s.mode)) anda(p); else { n++; bytes += s.size; } } };
    anda(RAIZ);
    return { n, bytes };
  }
  listar(dir = this.cwd): { nome: string; pasta: boolean; bytes: number }[] {
    const d = caminhoSeguro(dir, this.cwd);
    return this.py.FS.readdir(d).filter((f) => f !== "." && f !== "..").sort().map((f) => { const s = this.py.FS.stat(`${d}/${f}`); return { nome: f, pasta: this.py.FS.isDir(s.mode), bytes: s.size }; });
  }
  ler(p: string): string {
    const c = caminhoSeguro(p, this.cwd);
    if (this.py.FS.isDir(this.py.FS.stat(c).mode)) throw new Error(`${p} é uma pasta.`);
    return String(this.py.FS.readFile(c, { encoding: "utf8" }));
  }
  escreverArquivo(p: string, texto: string, anexar = false) {
    const c = caminhoSeguro(p, this.cwd);
    if (c === RAIZ) throw new Error("Escolha um nome de arquivo.");
    const existe = this.py.FS.analyzePath(c).exists;
    const antes = existe ? Number(this.py.FS.stat(c).size) : 0;
    const novo = anexar && existe ? this.ler(c) + texto : texto;
    if (new TextEncoder().encode(novo).length > LIMITES.bytesArquivo) throw new Error(`Arquivo grande demais (máximo ${LIMITES.bytesArquivo} bytes).`);
    const { n, bytes } = this.emDisco();
    if (!existe && n >= LIMITES.arquivos) throw new Error(`Limite de ${LIMITES.arquivos} arquivos atingido.`);
    if (bytes - antes + new TextEncoder().encode(novo).length > LIMITES.bytesTotal) throw new Error("Espaço do ambiente esgotado.");
    const pai = c.slice(0, c.lastIndexOf("/"));
    if (!this.py.FS.analyzePath(pai).exists) this.criarPasta(pai);
    this.py.FS.writeFile(c, novo);
  }
  criarPasta(p: string) {
    const c = caminhoSeguro(p, this.cwd);
    let acum = "";
    for (const s of c.split("/").filter(Boolean)) { acum += "/" + s; if (!this.py.FS.analyzePath(acum).exists) this.py.FS.mkdir(acum); }
  }
  apagar(p: string, recursivo = false) {
    const c = caminhoSeguro(p, this.cwd);
    if (c === RAIZ) throw new Error("A pasta raiz do ambiente não pode ser apagada.");
    if (this.py.FS.isDir(this.py.FS.stat(c).mode)) {
      for (const f of this.py.FS.readdir(c).filter((x) => x !== "." && x !== "..")) { if (!recursivo) throw new Error(`${p} não está vazia (use rm -r).`); this.apagar(`${c}/${f}`, true); }
      if (this.cwd === c || this.cwd.startsWith(c + "/")) this.mudarDir(RAIZ);
      this.py.FS.rmdir(c);
    } else this.py.FS.unlink(c);
  }
  mover(de: string, para: string) {
    const a = caminhoSeguro(de, this.cwd);
    let b = caminhoSeguro(para, this.cwd);
    if (this.py.FS.analyzePath(b).exists && this.py.FS.isDir(this.py.FS.stat(b).mode)) b = `${b}/${a.slice(a.lastIndexOf("/") + 1)}`;
    this.py.FS.rename(a, b);
  }
  copiar(de: string, para: string) {
    const a = caminhoSeguro(de, this.cwd);
    let b = caminhoSeguro(para, this.cwd);
    if (this.py.FS.analyzePath(b).exists && this.py.FS.isDir(this.py.FS.stat(b).mode)) b = `${b}/${a.slice(a.lastIndexOf("/") + 1)}`;
    this.escreverArquivo(b, this.ler(a));
  }
  existe = (p: string) => this.py.FS.analyzePath(caminhoSeguro(p, this.cwd)).exists;
  eDir = (p: string) => this.py.FS.isDir(this.py.FS.stat(caminhoSeguro(p, this.cwd)).mode);
  irPara(p: string) {
    const c = caminhoSeguro(p, this.cwd);
    if (!this.py.FS.analyzePath(c).exists || !this.eDir(c)) throw new Error(`${p}: não é uma pasta.`);
    this.mudarDir(c);
  }
  versao = () => this.py.version;
}
