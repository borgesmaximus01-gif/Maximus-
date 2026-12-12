/**
 * Análise estrutural de código (a ideia do CodeGraph e do Serena: símbolos, referências, dependências e impacto de uma mudança).
 * Implementação própria, leve e sem dependências: lê TypeScript/JavaScript e Python por padrões de texto, não por árvore sintática.
 * Por isso é uma aproximação: acerta bem o que é declarado de forma comum e pode errar com metaprogramação, nomes repetidos ou macros.
 */
export type Arquivo = { caminho: string; fonte: string };
export type Simbolo = { nome: string; tipo: "função" | "classe" | "constante" | "tipo" | "método"; arquivo: string; linha: number; exportado: boolean };
export type Importacao = { de: string; nomes: string[]; linha: number };
export type AnaliseArquivo = { caminho: string; linguagem: "ts" | "py" | "outra"; simbolos: Simbolo[]; importacoes: Importacao[]; chamadas: Set<string>; linhas: number };

const EXT_TS = /\.(?:[mc]?[jt]sx?)$/i;
const EXT_PY = /\.py$/i;
const PALAVRAS = new Set("if for while switch catch return function typeof new await async else do try finally throw delete void in of super import export class constructor require print len range str int float list dict set tuple isinstance super def lambda elif with yield assert raise not and or is None True False".split(" "));

export const linguagemDe = (caminho: string): AnaliseArquivo["linguagem"] => (EXT_TS.test(caminho) ? "ts" : EXT_PY.test(caminho) ? "py" : "outra");

/** Troca comentários e textos por espaços, mantendo as linhas, para que nomes dentro deles não contem como código. */
export function semComentarios(fonte: string, ling: AnaliseArquivo["linguagem"]): string {
  const brancos = (s: string) => s.replace(/[^\n]/g, " ");
  let t = fonte;
  if (ling === "py") {
    t = t.replace(/("""|''')[\s\S]*?\1/g, brancos).replace(/#[^\n]*/g, brancos);
  } else {
    t = t.replace(/\/\*[\s\S]*?\*\//g, brancos).replace(/(^|[^:\\])\/\/[^\n]*/g, (m, p: string) => p + brancos(m.slice(p.length)));
  }
  return t.replace(/(["'])(?:\\.|(?!\1)[^\\\n])*\1/g, (m) => m[0] + brancos(m.slice(1, -1)) + m[0]).replace(/`(?:\\.|[^\\`])*`/g, (m) => (ling === "py" ? m : "`" + brancos(m.slice(1, -1)) + "`"));
}

const linhaDe = (texto: string, indice: number) => texto.slice(0, indice).split("\n").length;

export function analisarArquivo(a: Arquivo): AnaliseArquivo {
  const ling = linguagemDe(a.caminho);
  const limpo = semComentarios(a.fonte, ling);
  const simbolos: Simbolo[] = [];
  const importacoes: Importacao[] = [];
  const add = (nome: string, tipo: Simbolo["tipo"], idx: number, exportado: boolean) => {
    if (!simbolos.some((s) => s.nome === nome && s.tipo === tipo && s.linha === linhaDe(limpo, idx))) simbolos.push({ nome, tipo, arquivo: a.caminho, linha: linhaDe(limpo, idx), exportado });
  };
  if (ling === "ts") {
    for (const m of limpo.matchAll(/^[ \t]*(export\s+(?:default\s+)?)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/gm)) add(m[2], "função", m.index!, !!m[1]);
    for (const m of limpo.matchAll(/^[ \t]*(export\s+(?:default\s+)?)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/gm)) add(m[2], "classe", m.index!, !!m[1]);
    for (const m of limpo.matchAll(/^[ \t]*(export\s+)?(?:type|interface|enum)\s+([A-Za-z_$][\w$]*)/gm)) add(m[2], "tipo", m.index!, !!m[1]);
    for (const m of limpo.matchAll(/^[ \t]*(export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=\s*(async\s*)?(\([^)]*\)|[A-Za-z_$][\w$]*)\s*(?::[^=\n]+)?=>/gm)) add(m[2], "função", m.index!, !!m[1]);
    for (const m of limpo.matchAll(/^[ \t]*(export\s+)?const\s+([A-Z][A-Z0-9_]{2,})\s*(?::[^=\n]+)?=/gm)) if (!simbolos.some((s) => s.nome === m[2])) add(m[2], "constante", m.index!, !!m[1]);
    // métodos: dentro de classes, "nome(args) {" com recuo
    for (const m of limpo.matchAll(/^[ \t]+(?:(?:public|private|protected|static|async|readonly|override)\s+)*([A-Za-z_$][\w$]*)\s*\([^)\n]*\)\s*(?::[^{\n]+)?\{/gm)) if (!PALAVRAS.has(m[1]) && /\bclass\b/.test(limpo.slice(0, m.index!))) add(m[1], "método", m.index!, false);
    for (const m of limpo.matchAll(/^[ \t]*export\s*\{([^}]+)\}/gm)) for (const n of m[1].split(",")) {
      const nome = n.trim().split(/\s+as\s+/)[0];
      const s = simbolos.find((x) => x.nome === nome);
      if (s) s.exportado = true;
    }
    for (const m of a.fonte.matchAll(/^[ \t]*import\s+(?:type\s+)?([^'"\n;]*?)\s*from\s*['"]([^'"\n]+)['"]/gm)) {
      const nomes = [...m[1].matchAll(/[A-Za-z_$][\w$]*/g)].map((x) => x[0]).filter((x) => x !== "as" && x !== "type");
      importacoes.push({ de: m[2], nomes, linha: linhaDe(a.fonte, m.index!) });
    }
    for (const m of a.fonte.matchAll(/^[ \t]*import\s*['"]([^'"\n]+)['"]/gm)) importacoes.push({ de: m[1], nomes: [], linha: linhaDe(a.fonte, m.index!) });
    for (const m of a.fonte.matchAll(/(?:require|import)\s*\(\s*['"]([^'"\n]+)['"]\s*\)/g)) importacoes.push({ de: m[1], nomes: [], linha: linhaDe(a.fonte, m.index!) });
    for (const m of a.fonte.matchAll(/^[ \t]*export\s*(?:\*|\{[^}]*\})\s*from\s*['"]([^'"\n]+)['"]/gm)) importacoes.push({ de: m[1], nomes: [], linha: linhaDe(a.fonte, m.index!) });
  } else if (ling === "py") {
    for (const m of limpo.matchAll(/^([ \t]*)(?:async\s+)?def\s+([A-Za-z_]\w*)/gm)) add(m[2], m[1] ? "método" : "função", m.index!, !m[2].startsWith("_"));
    for (const m of limpo.matchAll(/^class\s+([A-Za-z_]\w*)/gm)) add(m[1], "classe", m.index!, !m[1].startsWith("_"));
    for (const m of limpo.matchAll(/^([A-Z][A-Z0-9_]{2,})\s*(?::[^=\n]+)?=/gm)) add(m[1], "constante", m.index!, true);
    for (const m of limpo.matchAll(/^from\s+([.\w]+)\s+import\s+([^\n(]+|\([^)]*\))/gm)) importacoes.push({ de: m[1], nomes: [...m[2].matchAll(/[A-Za-z_]\w*/g)].map((x) => x[0]).filter((x) => x !== "as"), linha: linhaDe(limpo, m.index!) });
    for (const m of limpo.matchAll(/^import\s+([.\w, ]+)/gm)) for (const mod of m[1].split(",")) importacoes.push({ de: mod.trim().split(/\s+as\s+/)[0], nomes: [], linha: linhaDe(limpo, m.index!) });
  }
  const chamadas = new Set<string>();
  for (const m of limpo.matchAll(/(?<![\w$])([A-Za-z_$][\w$]*)\s*\(/g)) {
    if (PALAVRAS.has(m[1]) || /\b(?:def|function\s*\*?|class)\s+$/.test(limpo.slice(Math.max(0, m.index! - 16), m.index!))) continue; // a própria declaração não é chamada
    chamadas.add(m[1]);
  }
  return { caminho: a.caminho, linguagem: ling, simbolos, importacoes, chamadas, linhas: a.fonte.split("\n").length };
}

/** Resolve "./x", "../y", "@/lib/z" (alias do Next) e módulos Python relativos para um caminho do conjunto. Fora do conjunto: null. */
export function resolverImportacao(de: string, importador: string, caminhos: Set<string>): string | null {
  const base = importador.split("/").slice(0, -1);
  let alvo: string[];
  if (de.startsWith("@/")) alvo = ["src", ...de.slice(2).split("/")];
  else if (de.startsWith(".")) {
    if (/^\.+[\w]*$/.test(de) && !de.includes("/")) {
      const pontos = de.match(/^\.+/)![0].length; // Python: from .mod import x
      alvo = [...base.slice(0, Math.max(0, base.length - (pontos - 1))), ...de.slice(pontos).split(".").filter(Boolean)];
    } else {
      alvo = [...base];
      for (const p of de.split("/")) {
        if (p === "." || p === "") continue;
        if (p === "..") alvo.pop();
        else alvo.push(p);
      }
    }
  } else {
    const py = de.split(".").join("/");
    for (const sufixo of [`${py}.py`, `${py}/__init__.py`]) if (caminhos.has(sufixo)) return sufixo;
    return null;
  }
  const raiz = alvo.join("/");
  for (const c of [raiz, ...[".ts", ".tsx", ".js", ".jsx", ".mjs", ".py"].map((e) => raiz + e), ...["index.ts", "index.tsx", "index.js", "__init__.py"].map((i) => `${raiz}/${i}`)]) if (caminhos.has(c)) return c;
  return null;
}

export type Grafo = {
  arquivos: Map<string, AnaliseArquivo>;
  /** arquivo -> arquivos que ele importa (dentro do conjunto) */
  usa: Map<string, Set<string>>;
  /** arquivo -> arquivos que o importam */
  usadoPor: Map<string, Set<string>>;
};

export function construirGrafo(arquivos: Arquivo[]): Grafo {
  const mapa = new Map(arquivos.map((a) => [a.caminho, analisarArquivo(a)]));
  const nomes = new Set(mapa.keys());
  const usa = new Map<string, Set<string>>();
  const usadoPor = new Map<string, Set<string>>();
  for (const c of nomes) {
    usa.set(c, new Set());
    usadoPor.set(c, new Set());
  }
  for (const a of mapa.values())
    for (const i of a.importacoes) {
      const alvo = resolverImportacao(i.de, a.caminho, nomes);
      if (alvo && alvo !== a.caminho) {
        usa.get(a.caminho)!.add(alvo);
        usadoPor.get(alvo)!.add(a.caminho);
      }
    }
  return { arquivos: mapa, usa, usadoPor };
}

export const todosSimbolos = (g: Grafo): Simbolo[] => [...g.arquivos.values()].flatMap((a) => a.simbolos);

export function acharSimbolo(g: Grafo, nome: string): Simbolo[] {
  const n = nome.toLowerCase();
  return todosSimbolos(g).filter((s) => s.nome.toLowerCase() === n || (n.length >= 3 && s.nome.toLowerCase().includes(n)));
}

/** Arquivos que chamam o nome (e que o importam, quando a definição está em outro arquivo). */
export function chamadores(g: Grafo, nome: string): { arquivo: string; definidoAqui: boolean }[] {
  const defs = new Set(todosSimbolos(g).filter((s) => s.nome === nome).map((s) => s.arquivo));
  const out: { arquivo: string; definidoAqui: boolean }[] = [];
  for (const a of g.arquivos.values()) {
    if (!a.chamadas.has(nome)) continue;
    const dono = defs.has(a.caminho);
    const importa = a.importacoes.some((i) => i.nomes.includes(nome)) || [...(g.usa.get(a.caminho) ?? [])].some((d) => defs.has(d));
    if (dono || importa || defs.size === 0) out.push({ arquivo: a.caminho, definidoAqui: dono });
  }
  return out;
}

/** Quem pode quebrar se este arquivo mudar: dependentes diretos e indiretos, com a distância. */
export function impacto(g: Grafo, caminho: string): { arquivo: string; distancia: number }[] {
  if (!g.arquivos.has(caminho)) return [];
  const visto = new Map<string, number>([[caminho, 0]]);
  const fila = [caminho];
  while (fila.length) {
    const atual = fila.shift()!;
    for (const d of g.usadoPor.get(atual) ?? []) {
      if (visto.has(d)) continue;
      visto.set(d, visto.get(atual)! + 1);
      fila.push(d);
    }
  }
  visto.delete(caminho);
  return [...visto].map(([arquivo, distancia]) => ({ arquivo, distancia })).sort((a, b) => a.distancia - b.distancia || a.arquivo.localeCompare(b.arquivo));
}

/** Ciclos de importação (cada ciclo listado uma vez, a partir do menor caminho). */
export function ciclos(g: Grafo): string[][] {
  const out: string[][] = [];
  const cor = new Map<string, 0 | 1 | 2>();
  const pilha: string[] = [];
  const visita = (n: string) => {
    cor.set(n, 1);
    pilha.push(n);
    for (const v of [...(g.usa.get(n) ?? [])].sort()) {
      if (cor.get(v) === 1) {
        const ciclo = pilha.slice(pilha.indexOf(v));
        const i = ciclo.indexOf([...ciclo].sort()[0]);
        const norm = [...ciclo.slice(i), ...ciclo.slice(0, i)];
        if (!out.some((c) => c.join(">") === norm.join(">"))) out.push(norm);
      } else if (!cor.get(v)) visita(v);
    }
    pilha.pop();
    cor.set(n, 2);
  };
  for (const n of [...g.arquivos.keys()].sort()) if (!cor.get(n)) visita(n);
  return out;
}

/** Símbolos exportados que ninguém chama nem importa dentro do conjunto (candidatos a código morto, não prova). */
export function possiveisNaoUsados(g: Grafo): Simbolo[] {
  return todosSimbolos(g).filter((s) => {
    if (!s.exportado || s.tipo === "método") return false;
    return ![...g.arquivos.values()].some((a) => a.caminho !== s.arquivo && (a.chamadas.has(s.nome) || a.importacoes.some((i) => i.nomes.includes(s.nome))));
  });
}

export function resumoDoGrafo(g: Grafo, limite = 40): string {
  const arqs = [...g.arquivos.values()];
  const simb = todosSimbolos(g);
  const linhas = [`${arqs.length} arquivos, ${arqs.reduce((n, a) => n + a.linhas, 0)} linhas, ${simb.length} símbolos.`];
  const centrais = arqs.map((a) => ({ c: a.caminho, n: g.usadoPor.get(a.caminho)?.size ?? 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 8);
  if (centrais.length) linhas.push("Mais usados: " + centrais.map((x) => `${x.c} (${x.n})`).join(", "));
  const cs = ciclos(g);
  linhas.push(cs.length ? `Ciclos de importação: ${cs.slice(0, 5).map((c) => c.join(" → ") + " → " + c[0]).join(" | ")}` : "Sem ciclos de importação.");
  for (const a of arqs.slice(0, limite)) {
    const ex = a.simbolos.filter((s) => s.exportado).map((s) => s.nome);
    linhas.push(`- ${a.caminho} (${a.linhas} l): ${ex.slice(0, 12).join(", ") || "sem exportações"}${ex.length > 12 ? "…" : ""}`);
  }
  if (arqs.length > limite) linhas.push(`… e mais ${arqs.length - limite} arquivos.`);
  return linhas.join("\n");
}
