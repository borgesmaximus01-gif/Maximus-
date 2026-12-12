// Fórmulas (subconjunto de LaTeX) e realce de código, sem HTML cru: tudo vira dados que o React desenha como elementos.
// O texto de entrada vem de um modelo de linguagem ou do usuário, então é tratado como não confiável.

/* ======================================================================== LaTeX -> MathML */

export type MNode =
  | { n: "mi" | "mn" | "mo" | "mtext"; t: string }
  | { n: "mrow" | "msup" | "msub" | "msubsup" | "mfrac" | "msqrt" | "mroot" | "munder" | "mover" | "munderover"; c: MNode[] };

/** Únicos elementos que o renderizador aceita. */
export const TAGS_MATH = new Set(["mi", "mn", "mo", "mtext", "mrow", "msup", "msub", "msubsup", "mfrac", "msqrt", "mroot", "munder", "mover", "munderover"]);

const GREGAS: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
};
const OPS: Record<string, string> = {
  cdot: "⋅", times: "×", div: "÷", pm: "±", mp: "∓", leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠", approx: "≈", equiv: "≡", sim: "∼", infty: "∞",
  to: "→", rightarrow: "→", leftarrow: "←", Rightarrow: "⇒", Leftarrow: "⇐", leftrightarrow: "↔", Leftrightarrow: "⇔", mapsto: "↦", in: "∈", notin: "∉",
  subset: "⊂", subseteq: "⊆", supset: "⊃", cup: "∪", cap: "∩", forall: "∀", exists: "∃", partial: "∂", nabla: "∇", ldots: "…", cdots: "⋯", dots: "…",
  circ: "∘", propto: "∝", angle: "∠", perp: "⊥", parallel: "∥", ll: "≪", gg: "≫", prime: "′", mid: "∣", neg: "¬", land: "∧", lor: "∨", ast: "∗", star: "⋆", bullet: "•", degree: "°",
};
const FUNCOES = new Set(["sin", "cos", "tan", "cot", "sec", "csc", "log", "ln", "exp", "min", "max", "det", "gcd", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "sup", "inf"]);
const GRANDES: Record<string, string> = { sum: "∑", prod: "∏", int: "∫", oint: "∮" };
const ESPACOS = new Set([",", ";", ":", "!", " ", "quad", "qquad"]);
const BB: Record<string, string> = { R: "ℝ", N: "ℕ", Z: "ℤ", Q: "ℚ", C: "ℂ", P: "ℙ" };
const ACENTOS: Record<string, string> = { vec: "→", hat: "^", bar: "¯", overline: "¯", dot: "˙", tilde: "~", widehat: "^", widetilde: "~" };
const TEXTO = new Set(["text", "mathrm", "operatorname", "mathbf", "textbf", "mathit", "mbox", "boldsymbol", "mathcal", "mathsf", "textit"]);

export const LIMITE_TEX = 2000;
const MAX_NOS = 800;
const MAX_PROF = 24;

class Estouro extends Error {}

function tokenizar(src: string): string[] {
  return src.match(/\\[A-Za-z]+|\\[\s\S]|[{}^_&\[\]]|\d+(?:\.\d+)?|[A-Za-z]|\s+|[\s\S]/g) ?? [];
}

class Leitor {
  i = 0;
  nos = 0;
  constructor(readonly t: string[]) {}
  espia() {
    return this.t[this.i];
  }
  pula() {
    while (this.i < this.t.length && /^\s+$/.test(this.t[this.i])) this.i++;
  }
  conta() {
    if (++this.nos > MAX_NOS) throw new Estouro();
  }
}

const no = (n: "mi" | "mn" | "mo" | "mtext", t: string): MNode => ({ n, t });
const row = (c: MNode[]): MNode => (c.length === 1 ? c[0] : { n: "mrow", c });

function sequencia(L: Leitor, fecha: boolean, prof: number): MNode[] {
  if (prof > MAX_PROF) throw new Estouro();
  const out: MNode[] = [];
  for (;;) {
    L.pula();
    const t = L.espia();
    if (t === undefined) break;
    if (t === "}") {
      if (fecha) break;
      L.i++; // chave solta: ignora
      continue;
    }
    let base: MNode;
    if (t === "^" || t === "_") base = { n: "mrow", c: [] };
    else base = atomo(L, prof + 1);
    out.push(escritos(L, base, prof));
  }
  return out;
}

function arg(L: Leitor, prof: number): MNode {
  if (prof > MAX_PROF) throw new Estouro();
  L.pula();
  const t = L.espia();
  if (t === undefined) return { n: "mrow", c: [] };
  if (t === "{") {
    L.i++;
    const c = sequencia(L, true, prof + 1);
    if (L.espia() === "}") L.i++;
    return row(c);
  }
  return atomo(L, prof + 1);
}

function textoCru(L: Leitor): string {
  L.pula();
  if (L.espia() !== "{") {
    const t = L.t[L.i++];
    return t ?? "";
  }
  L.i++;
  let d = 1;
  let s = "";
  while (L.i < L.t.length) {
    const t = L.t[L.i++];
    if (t === "{") d++;
    else if (t === "}" && --d === 0) break;
    s += t;
  }
  return s;
}

function escritos(L: Leitor, base: MNode, prof: number): MNode {
  let sub: MNode | null = null;
  let sup: MNode | null = null;
  for (;;) {
    L.pula();
    const t = L.espia();
    if (t === "^" && !sup) {
      L.i++;
      sup = arg(L, prof + 1);
    } else if (t === "_" && !sub) {
      L.i++;
      sub = arg(L, prof + 1);
    } else break;
  }
  if (!sub && !sup) return base;
  L.conta();
  const limites = base.n === "mo" && (base.t === "∑" || base.t === "∏") || (base.n === "mi" && base.t === "lim");
  if (limites) {
    if (sub && sup) return { n: "munderover", c: [base, sub, sup] };
    return sub ? { n: "munder", c: [base, sub] } : { n: "mover", c: [base, sup!] };
  }
  if (sub && sup) return { n: "msubsup", c: [base, sub, sup] };
  return sub ? { n: "msub", c: [base, sub] } : { n: "msup", c: [base, sup!] };
}

function atomo(L: Leitor, prof: number): MNode {
  if (prof > MAX_PROF) throw new Estouro();
  L.conta();
  const t = L.t[L.i++];
  if (t === undefined) return { n: "mrow", c: [] };
  if (t === "{") {
    const c = sequencia(L, true, prof + 1);
    if (L.espia() === "}") L.i++;
    return row(c);
  }
  if (t === "&") return no("mtext", " ");
  if (/^\d/.test(t)) return no("mn", t);
  if (/^[A-Za-z]$/.test(t)) return no("mi", t);
  if (t[0] !== "\\") return no("mo", t);

  const nome = t.slice(1);
  if (nome in GREGAS) return no("mi", GREGAS[nome]);
  if (Object.hasOwn(OPS, nome)) return no("mo", OPS[nome]);
  if (Object.hasOwn(GRANDES, nome)) return no("mo", GRANDES[nome]);
  if (nome === "lim") return no("mi", "lim");
  if (FUNCOES.has(nome)) return no("mi", nome);
  if (ESPACOS.has(nome)) return no("mtext", " ");
  if (nome === "\\") return no("mtext", " ");
  if (/^[%$&_#{}]$/.test(nome)) return no("mo", nome);
  if (nome === "frac" || nome === "dfrac" || nome === "tfrac") {
    const a = arg(L, prof + 1);
    const b = arg(L, prof + 1);
    return { n: "mfrac", c: [a, b] };
  }
  if (nome === "sqrt") {
    L.pula();
    if (L.espia() === "[") {
      L.i++;
      let idx = "";
      while (L.i < L.t.length && L.t[L.i] !== "]") idx += L.t[L.i++];
      L.i++;
      const corpo = arg(L, prof + 1);
      return { n: "mroot", c: [corpo, row(tokenizar(idx.trim()).filter((x) => !/^\s+$/.test(x)).map((x) => (/^\d/.test(x) ? no("mn", x) : no("mi", x))))] };
    }
    return { n: "msqrt", c: [arg(L, prof + 1)] };
  }
  if (nome === "mathbb") {
    const s = textoCru(L);
    return no("mi", [...s].map((ch) => BB[ch] ?? ch).join(""));
  }
  if (TEXTO.has(nome)) return no("mtext", textoCru(L));
  if (Object.hasOwn(ACENTOS, nome)) return { n: "mover", c: [arg(L, prof + 1), no("mo", ACENTOS[nome])] };
  if (nome === "underline") return arg(L, prof + 1);
  if (nome === "left" || nome === "right") {
    L.pula();
    const d = L.t[L.i++];
    if (d === undefined || d === ".") return { n: "mrow", c: [] };
    const mapa: Record<string, string> = { "\\{": "{", "\\}": "}", "\\|": "‖", "\\langle": "⟨", "\\rangle": "⟩", "\\lvert": "|", "\\rvert": "|" };
    return no("mo", mapa[d] ?? d);
  }
  if (nome === "big" || nome === "Big" || nome === "bigg" || nome === "Bigg") {
    L.pula();
    const d = L.t[L.i++];
    return d ? no("mo", d.replace(/^\\/, "")) : { n: "mrow", c: [] };
  }
  // Comando desconhecido (\href, \url, \htmlClass, \begin…): vira texto inofensivo.
  return no("mtext", t);
}

/** Converte LaTeX simples em uma árvore de elementos MathML permitidos; null se for grande demais ou profundo demais. */
export function latexParaMath(tex: string): MNode | null {
  if (tex.length > LIMITE_TEX) return null;
  try {
    const L = new Leitor(tokenizar(tex));
    const c = sequencia(L, false, 0);
    return { n: "mrow", c };
  } catch (e) {
    if (e instanceof Estouro) return null;
    throw e;
  }
}

/* ======================================================================== blocos e trechos de Markdown */

export type Bloco =
  | { k: "code"; lang: string; code: string }
  | { k: "math"; tex: string }
  | { k: "p"; t: string }
  | { k: "ul"; itens: string[] };

export function blocos(texto: string): Bloco[] {
  const out: Bloco[] = [];
  const linhas = texto.split("\n");
  let lista: string[] = [];
  const fechaLista = () => {
    if (lista.length) out.push({ k: "ul", itens: lista });
    lista = [];
  };
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    const f = /^\s*```\s*([\w+#.-]{0,20})\s*$/.exec(l);
    if (f) {
      fechaLista();
      const corpo: string[] = [];
      i++;
      while (i < linhas.length && !/^\s*```\s*$/.test(linhas[i])) corpo.push(linhas[i++]);
      out.push({ k: "code", lang: f[1].toLowerCase(), code: corpo.join("\n") });
      continue;
    }
    const m1 = /^\s*\$\$(.+?)\$\$\s*$/.exec(l) ?? /^\s*\\\[(.+?)\\\]\s*$/.exec(l);
    if (m1) {
      fechaLista();
      out.push({ k: "math", tex: m1[1].trim() });
      continue;
    }
    const ab = /^\s*(\$\$|\\\[)\s*(.*)$/.exec(l);
    if (ab && !/\$\$|\\\]/.test(ab[2])) {
      const fim = ab[1] === "$$" ? "$$" : "\\]";
      const corpo: string[] = ab[2] ? [ab[2]] : [];
      let j = i + 1;
      let achou = false;
      while (j < linhas.length && j - i < 40) {
        const k = linhas[j].indexOf(fim);
        if (k >= 0) {
          if (linhas[j].slice(0, k).trim()) corpo.push(linhas[j].slice(0, k));
          achou = true;
          break;
        }
        corpo.push(linhas[j]);
        j++;
      }
      if (achou) {
        fechaLista();
        out.push({ k: "math", tex: corpo.join(" ").trim() });
        i = j;
        continue;
      }
    }
    const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (li) {
      lista.push(li[1]);
      continue;
    }
    fechaLista();
    if (l.trim()) out.push({ k: "p", t: l });
  }
  fechaLista();
  return out;
}

export type Trecho = { k: "t" | "b" | "i" | "code" | "m"; s: string };

const RE_INLINE = /(`[^`\n]+`)|(\*\*[^*]+\*\*)|((?<![\w])_[^_\n]+_(?![\w]))|(\\\([^\n]+?\\\))|((?<![\\\w$])\$(?![\s$])[^$\n]+?(?<![\s\\])\$(?!\d))/g;

export function trechos(texto: string): Trecho[] {
  const out: Trecho[] = [];
  let ultimo = 0;
  for (const m of texto.matchAll(RE_INLINE)) {
    const i = m.index ?? 0;
    if (i > ultimo) out.push({ k: "t", s: texto.slice(ultimo, i) });
    const tok = m[0];
    if (m[1]) out.push({ k: "code", s: tok.slice(1, -1) });
    else if (m[2]) out.push({ k: "b", s: tok.slice(2, -2) });
    else if (m[3]) out.push({ k: "i", s: tok.slice(1, -1) });
    else if (m[4]) out.push({ k: "m", s: tok.slice(2, -2) });
    else out.push({ k: "m", s: tok.slice(1, -1) });
    ultimo = i + tok.length;
  }
  if (ultimo < texto.length) out.push({ k: "t", s: texto.slice(ultimo) });
  return out;
}

/* ======================================================================== realce de código */

export type Tok = { t: "kw" | "str" | "num" | "com" | "fn" | "txt"; s: string };

const KW_CLIKE = "abstract as async await break case catch class const continue debugger default defer delete do else enum export extends false final finally fn for from func function go goto if impl implements import in instanceof interface let match mod mut namespace new nil null of override package private protected pub public readonly return self static struct super switch this throw throws trait true try type typeof undefined use var void volatile where while with yield int long float double char bool boolean string byte short unsigned signed auto using template typename virtual operator inline extern sizeof";
const KW_PY = "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield self print";
const KW_SH = "if then else elif fi for while until do done case esac function in select time return exit export local readonly unset echo cd ls cat grep sed awk git npm sudo";
const KW_SQL = "select from where insert into values update set delete create table alter drop index join inner left right outer on group by order having limit offset union all distinct as and or not null is in like between exists primary key foreign references default unique count sum avg min max case when then else end";
const KW_JSON = "true false null";

type Familia = { kw: Set<string>; com: RegExp[]; str: string; ci?: boolean };

const set = (s: string) => new Set(s.split(" "));
const FAMILIAS: Record<string, Familia> = {
  clike: { kw: set(KW_CLIKE), com: [/\/\/[^\n]*/, /\/\*[\s\S]*?(?:\*\/|$)/], str: "\"(?:\\\\.|[^\"\\\\\\n])*\"?|'(?:\\\\.|[^'\\\\\\n])*'?|`(?:\\\\.|[^`\\\\])*`?" },
  py: { kw: set(KW_PY), com: [/#[^\n]*/], str: "(?:\"\"\"[\\s\\S]*?(?:\"\"\"|$)|'''[\\s\\S]*?(?:'''|$))|\"(?:\\\\.|[^\"\\\\\\n])*\"?|'(?:\\\\.|[^'\\\\\\n])*'?" },
  sh: { kw: set(KW_SH), com: [/#[^\n]*/], str: "\"(?:\\\\.|[^\"\\\\])*\"?|'[^']*'?" },
  sql: { kw: set(KW_SQL), com: [/--[^\n]*/, /\/\*[\s\S]*?(?:\*\/|$)/], str: "'(?:''|[^'])*'?|\"[^\"\\n]*\"?", ci: true },
  json: { kw: set(KW_JSON), com: [], str: "\"(?:\\\\.|[^\"\\\\\\n])*\"?" },
  markup: { kw: new Set(), com: [/<!--[\s\S]*?(?:-->|$)/], str: "\"[^\"\\n]*\"?|'[^'\\n]*'?" },
};
const ALIAS: Record<string, string> = {
  js: "clike", javascript: "clike", jsx: "clike", ts: "clike", typescript: "clike", tsx: "clike", java: "clike", c: "clike", cpp: "clike", "c++": "clike", cs: "clike", csharp: "clike", "c#": "clike", go: "clike", rust: "clike", rs: "clike", kotlin: "clike", swift: "clike", php: "clike", css: "clike", scss: "clike", dart: "clike",
  py: "py", python: "py", sh: "sh", bash: "sh", shell: "sh", zsh: "sh", console: "sh", sql: "sql", json: "json", jsonc: "json",
  html: "markup", xml: "markup", svg: "markup",
};
export const MAX_REALCE = 20_000;

const reCache = new Map<string, RegExp>();
function motor(nome: string): RegExp {
  let r = reCache.get(nome);
  if (!r) {
    const f = FAMILIAS[nome];
    const com = f.com.map((c) => `(${c.source})`).join("|");
    const partes = [com || "(?!)", `(${f.str})`, nome === "markup" ? "(<\\/?[A-Za-z][\\w:-]*|\\/?>)" : "((?!))", "(\\b\\d[\\d_]*(?:\\.\\d+)?(?:e[+-]?\\d+)?\\b|\\b0x[0-9a-fA-F]+\\b)", "([A-Za-z_$][\\w$]*)"];
    r = new RegExp(partes.join("|"), "g");
    reCache.set(nome, r);
  }
  return r;
}

/** Divide o código em pedaços coloridos. Linguagem desconhecida ou código enorme volta como texto simples. */
export function realcar(code: string, lang: string): Tok[] {
  const fam = ALIAS[lang];
  if (!fam || code.length > MAX_REALCE) return [{ t: "txt", s: code }];
  const f = FAMILIAS[fam];
  const re = motor(fam);
  const nComs = f.com.length;
  const out: Tok[] = [];
  let ultimo = 0;
  re.lastIndex = 0;
  for (let m = re.exec(code); m; m = re.exec(code)) {
    if (m[0] === "") {
      re.lastIndex++;
      continue;
    }
    if (m.index > ultimo) out.push({ t: "txt", s: code.slice(ultimo, m.index) });
    const s = m[0];
    const g = m.slice(1).findIndex((x) => x !== undefined);
    if (g >= 0 && g < nComs) out.push({ t: "com", s });
    else if (g === nComs) out.push({ t: "str", s });
    else if (g === nComs + 1) out.push({ t: "kw", s });
    else if (g === nComs + 2) out.push({ t: "num", s });
    else {
      const chave = f.ci ? s.toLowerCase() : s;
      if (f.kw.has(chave)) out.push({ t: "kw", s });
      else if (code[m.index + s.length] === "(" && fam !== "sql") out.push({ t: "fn", s });
      else out.push({ t: "txt", s });
    }
    ultimo = m.index + s.length;
  }
  if (ultimo < code.length) out.push({ t: "txt", s: code.slice(ultimo) });
  return out;
}
