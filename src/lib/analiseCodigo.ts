/**
 * Análise estrutural de um repositório TypeScript/JavaScript (inspirada em CodeGraph): grafo de imports, exportações,
 * impacto de uma mudança (quem depende, direta e indiretamente), testes ligados, ciclos e arquivos sem importador.
 * É léxica (expressões regulares), não um compilador: não resolve tipos, imports dinâmicos montados em texto nem reexportações
 * por "export *" além do primeiro nível. Diz isso no resultado (`limites`). Roda 100% no navegador, sem enviar código a lugar nenhum.
 */
export type Arquivo = { path: string; texto: string };
export type Grafo = { arquivos: string[]; importa: Map<string, string[]>; importadoPor: Map<string, string[]>; exportacoes: Map<string, string[]>; externos: Map<string, string[]>; naoResolvidos: { de: string; spec: string }[] };

const EXT = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".mts"];
const norm = (p: string) => {
  const out: string[] = [];
  for (const s of p.replace(/\\/g, "/").split("/")) {
    if (s === "" || s === ".") continue;
    if (s === "..") out.pop();
    else out.push(s);
  }
  return out.join("/");
};
const dir = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf("/")));
const ehTeste = (p: string) => /(^|\/)(tests?|__tests__|e2e)\//.test(p) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(p);
export { ehTeste };

const RE_IMPORT = [
  /\bimport\s+(?:type\s+)?(?:[\w*{}\s,$]+?\s+from\s+)?["']([^"']+)["']/g,
  /\bexport\s+(?:type\s+)?(?:\*|\{[^}]*\})\s+from\s+["']([^"']+)["']/g,
  /\bimport\(\s*["']([^"']+)["']\s*\)/g,
  /\brequire\(\s*["']([^"']+)["']\s*\)/g,
];
const RE_EXPORT = /\bexport\s+(?:declare\s+)?(?:async\s+)?(?:const|let|var|function\*?|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/g;

export function especificadores(texto: string): string[] {
  const sem = texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  const s = new Set<string>();
  for (const re of RE_IMPORT) for (const m of sem.matchAll(re)) s.add(m[1]);
  return [...s];
}

export function resolver(de: string, spec: string, existentes: Set<string>, alias: Record<string, string> = { "@/": "src/" }): string | null {
  let base: string | null = null;
  if (spec.startsWith(".")) base = norm(`${dir(de)}/${spec}`);
  else for (const [a, r] of Object.entries(alias)) if (spec.startsWith(a)) base = norm(r + spec.slice(a.length));
  if (base === null) return null;
  const candidatos = [base, ...EXT.map((e) => base + e), ...EXT.map((e) => `${base}/index${e}`)];
  return candidatos.find((c) => existentes.has(c)) ?? null;
}

export function construir(arquivos: Arquivo[]): Grafo {
  const existentes = new Set(arquivos.map((a) => norm(a.path)));
  const importa = new Map<string, string[]>(), importadoPor = new Map<string, string[]>(), exportacoes = new Map<string, string[]>(), externos = new Map<string, string[]>();
  const naoResolvidos: Grafo["naoResolvidos"] = [];
  for (const a of arquivos) {
    const p = norm(a.path);
    importa.set(p, []);
    importadoPor.set(p, importadoPor.get(p) ?? []);
    exportacoes.set(p, [...new Set([...a.texto.matchAll(RE_EXPORT)].map((m) => m[1]))]);
    const ext = new Set<string>();
    for (const spec of especificadores(a.texto)) {
      if (/\.(css|scss|svg|png|jpe?g|webp|ico|json|wasm|woff2?)$/.test(spec)) continue; // recurso, não código
      const r = resolver(p, spec, existentes);
      if (r) {
        if (r !== p && !importa.get(p)!.includes(r)) {
          importa.get(p)!.push(r);
          importadoPor.set(r, [...(importadoPor.get(r) ?? []), p]);
        }
      } else if (spec.startsWith(".") || spec.startsWith("@/")) naoResolvidos.push({ de: p, spec });
      else ext.add(spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]);
    }
    externos.set(p, [...ext]);
  }
  return { arquivos: [...existentes], importa, importadoPor, exportacoes, externos, naoResolvidos };
}

/** Tudo que pode quebrar se `arquivo` mudar: dependentes diretos e indiretos (busca em largura), com a distância. */
export function impacto(g: Grafo, arquivo: string): { arquivo: string; distancia: number }[] {
  const ini = norm(arquivo);
  const vistos = new Map<string, number>([[ini, 0]]);
  const fila = [ini];
  while (fila.length) {
    const a = fila.shift()!;
    for (const d of g.importadoPor.get(a) ?? []) if (!vistos.has(d)) { vistos.set(d, vistos.get(a)! + 1); fila.push(d); }
  }
  vistos.delete(ini);
  return [...vistos].map(([arquivo, distancia]) => ({ arquivo, distancia })).sort((a, b) => a.distancia - b.distancia || a.arquivo.localeCompare(b.arquivo));
}
export const testesAfetados = (g: Grafo, arquivo: string) => impacto(g, arquivo).filter((x) => ehTeste(x.arquivo)).map((x) => x.arquivo);

/** Ciclos de importação (componentes fortemente conexos com mais de um arquivo) — Tarjan. */
export function ciclos(g: Grafo): string[][] {
  let i = 0;
  const idx = new Map<string, number>(), baixo = new Map<string, number>(), pilha: string[] = [], naPilha = new Set<string>(), out: string[][] = [];
  const visita = (v: string) => {
    idx.set(v, i); baixo.set(v, i); i++; pilha.push(v); naPilha.add(v);
    for (const w of g.importa.get(v) ?? []) {
      if (!idx.has(w)) { visita(w); baixo.set(v, Math.min(baixo.get(v)!, baixo.get(w)!)); } else if (naPilha.has(w)) baixo.set(v, Math.min(baixo.get(v)!, idx.get(w)!));
    }
    if (baixo.get(v) === idx.get(v)) {
      const comp: string[] = [];
      for (let w = ""; w !== v; ) { w = pilha.pop()!; naPilha.delete(w); comp.push(w); }
      if (comp.length > 1) out.push(comp.sort());
    }
  };
  for (const v of g.arquivos) if (!idx.has(v)) visita(v);
  return out;
}

/** Arquivos de código que ninguém importa e que não são entrada do framework (page/route/layout/config/teste). */
export function semImportador(g: Grafo): string[] {
  return g.arquivos.filter((a) => !ehTeste(a) && (g.importadoPor.get(a) ?? []).length === 0 && !/(^|\/)(page|route|layout|error|not-found|manifest|proxy|middleware)\.[tj]sx?$|\.config\.|^scripts\/|\.d\.ts$|worker/.test(a));
}
export const limites = "Análise léxica por expressões regulares: não resolve tipos nem imports montados em texto, e vê só os arquivos que você escolheu.";
