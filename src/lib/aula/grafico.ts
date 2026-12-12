/**
 * Gráficos de funções para a lousa. As expressões são texto vindo das aulas (e, nas aulas geradas por IA, de terceiros),
 * então NÃO passam por eval: há um analisador próprio, com lista fixa de operadores e funções, e limite de tamanho.
 */
export type Curva = { expr: string; rotulo?: string };
export type Grafico = { curvas: Curva[]; x: [number, number]; y?: [number, number]; titulo?: string };

type No = { t: "n"; v: number } | { t: "x" } | { t: "u"; f: (a: number) => number; a: No } | { t: "b"; op: string; l: No; r: No };

const FUNCOES: Record<string, (a: number) => number> = { sin: Math.sin, sen: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, raiz: Math.sqrt, ln: Math.log, log: Math.log10, exp: Math.exp, abs: Math.abs };
const CONSTANTES: Record<string, number> = { pi: Math.PI, e: Math.E };
const MAX_EXPR = 120;

type Tok = { k: "n"; v: number } | { k: "id"; v: string } | { k: "op"; v: string };

function lexar(s: string): Tok[] | null {
  const out: Tok[] = [];
  const t = s.toLowerCase().replace(/\s+/g, "").replace(/−/g, "-").replace(/·|×/g, "*").replace(/²/g, "^2").replace(/³/g, "^3").replace(/π/g, "pi").replace(/,/g, ".");
  for (let i = 0; i < t.length; ) {
    const c = t[i];
    if (/[0-9.]/.test(c)) {
      const m = /^\d*\.?\d+(?:e[+-]?\d+)?|^\d+\.?/.exec(t.slice(i));
      if (!m) return null;
      out.push({ k: "n", v: Number(m[0]) });
      i += m[0].length;
    } else if (/[a-z]/.test(c)) {
      const m = /^[a-z]+/.exec(t.slice(i))!;
      out.push({ k: "id", v: m[0] });
      i += m[0].length;
    } else if ("+-*/^()".includes(c)) {
      out.push({ k: "op", v: c });
      i++;
    } else return null;
  }
  return out;
}

/** Gramática: soma > produto (inclui multiplicação implícita: 2x, 3(x+1)) > potência (direita) > unário > átomo. */
export function analisar(expr: string): No | null {
  if (expr.length > MAX_EXPR) return null;
  const tk = lexar(expr);
  if (!tk || !tk.length) return null;
  let p = 0;
  const op = (v: string) => (tk[p]?.k === "op" && tk[p].v === v ? (p++, true) : false);
  const atomo = (): No | null => {
    const t = tk[p];
    if (!t) return null;
    if (t.k === "n") return p++, { t: "n", v: t.v };
    if (t.k === "id") {
      p++;
      if (t.v === "x") return { t: "x" };
      if (Object.hasOwn(CONSTANTES, t.v)) return { t: "n", v: CONSTANTES[t.v] };
      const f = Object.hasOwn(FUNCOES, t.v) ? FUNCOES[t.v] : undefined;
      if (!f || !op("(")) return null;
      const a = soma();
      if (!a || !op(")")) return null;
      return { t: "u", f, a };
    }
    if (t.v === "(") {
      p++;
      const a = soma();
      return a && op(")") ? a : null;
    }
    return null;
  };
  const potencia = (): No | null => {
    const b = atomo();
    if (!b) return null;
    if (op("^")) {
      const e = unario();
      return e && { t: "b", op: "^", l: b, r: e };
    }
    return b;
  };
  /** O menos unário pega o resultado da potência: -x^2 = -(x^2). */
  function unario(): No | null {
    if (op("-")) {
      const a = unario();
      return a && { t: "u", f: (v) => -v, a };
    }
    if (op("+")) return unario();
    return potencia();
  }
  const produto = (): No | null => {
    let l = unario();
    while (l) {
      if (op("*")) {
        const r = unario();
        if (!r) return null;
        l = { t: "b", op: "*", l, r };
      } else if (op("/")) {
        const r = unario();
        if (!r) return null;
        l = { t: "b", op: "/", l, r };
      } else if (tk[p] && (tk[p].k === "n" || tk[p].k === "id" || (tk[p].k === "op" && tk[p].v === "("))) {
        const r = potencia(); // multiplicação implícita
        if (!r) return null;
        l = { t: "b", op: "*", l, r };
      } else break;
    }
    return l;
  };
  function soma(): No | null {
    let l = produto();
    while (l) {
      const mais = op("+");
      const menos = !mais && op("-");
      if (!mais && !menos) break;
      const r = produto();
      if (!r) return null;
      l = { t: "b", op: mais ? "+" : "-", l, r };
    }
    return l;
  }
  const raiz = soma();
  return raiz && p === tk.length ? raiz : null;
}

const aval = (n: No, x: number): number => {
  switch (n.t) {
    case "n": return n.v;
    case "x": return x;
    case "u": return n.f(aval(n.a, x));
    case "b": {
      const a = aval(n.l, x);
      const b = aval(n.r, x);
      return n.op === "+" ? a + b : n.op === "-" ? a - b : n.op === "*" ? a * b : n.op === "/" ? a / b : Math.pow(a, b);
    }
  }
};

/** Função avaliável, ou null se a expressão for inválida. */
export function compilar(expr: string): ((x: number) => number) | null {
  const a = analisar(expr);
  return a ? (x) => aval(a, x) : null;
}

export type Ponto = { x: number; y: number };
/** Amostra a curva em segmentos contínuos: corta em valores não finitos e em saltos (assíntotas). */
export function amostrar(f: (x: number) => number, x: [number, number], y: [number, number], n = 240): Ponto[][] {
  const segs: Ponto[][] = [];
  let atual: Ponto[] = [];
  let anterior: number | null = null;
  const faixa = y[1] - y[0];
  for (let i = 0; i <= n; i++) {
    const xv = x[0] + ((x[1] - x[0]) * i) / n;
    const yv = f(xv);
    const ok = Number.isFinite(yv) && Math.abs(yv) < 1e6;
    const salto = ok && anterior !== null && Math.abs(yv - anterior) > faixa * 1.5;
    if (!ok || salto) {
      if (atual.length > 1) segs.push(atual);
      atual = ok ? [{ x: xv, y: yv }] : [];
      anterior = ok ? yv : null;
      continue;
    }
    atual.push({ x: xv, y: yv });
    anterior = yv;
  }
  if (atual.length > 1) segs.push(atual);
  return segs;
}

/** Faixa vertical automática: percentis das amostras, com folga, para não esmagar o gráfico por causa de uma assíntota. */
export function faixaY(fs: ((x: number) => number)[], x: [number, number]): [number, number] {
  const v: number[] = [];
  for (const f of fs) for (let i = 0; i <= 200; i++) { const y = f(x[0] + ((x[1] - x[0]) * i) / 200); if (Number.isFinite(y) && Math.abs(y) < 1e6) v.push(y); }
  if (!v.length) return [-1, 1];
  v.sort((a, b) => a - b);
  let lo = v[Math.floor(v.length * 0.02)];
  let hi = v[Math.ceil(v.length * 0.98) - 1];
  if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
  const m = (hi - lo) * 0.1;
  return [lo - m, hi + m];
}

export function validar(g: Grafico): string | null {
  if (!g.curvas.length || g.curvas.length > 4) return "de 1 a 4 curvas";
  if (!(g.x[0] < g.x[1])) return "intervalo de x inválido";
  if (g.y && !(g.y[0] < g.y[1])) return "intervalo de y inválido";
  for (const c of g.curvas) if (!compilar(c.expr)) return `expressão inválida: ${c.expr.slice(0, 40)}`;
  return null;
}
