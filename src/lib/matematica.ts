/**
 * Calculadora do cérebro local: entende contas escritas do jeito que a gente fala ("8 vezes 7", "quanto é 15% de 200",
 * "raiz quadrada de 144", "dois mais três vezes quatro"). Só responde quando a mensagem INTEIRA é uma conta;
 * qualquer outra coisa devolve null (e quem responde é o modelo de linguagem). Sem eval: parser próprio.
 */

const UNID: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
  onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezasseis: 16, dezessete: 17, dezassete: 17, dezoito: 18, dezenove: 19, dezanove: 19,
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90,
  cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500,
  seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900,
};
const ESCALA: Record<string, number> = { mil: 1e3, milhao: 1e6, milhoes: 1e6, bilhao: 1e9, bilhoes: 1e9 };

const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const ehNumPal = (w: string) => w in UNID || w in ESCALA;

/** "vinte e três" -> 23, "dois mil e quinhentos" -> 2500. */
function palavrasParaNumero(ws: string[]): number {
  let total = 0;
  let atual = 0;
  for (const w of ws) {
    if (w === "e") continue;
    if (w in UNID) atual += UNID[w];
    else {
      const f = ESCALA[w];
      if (f >= 1e6) {
        total += (atual || 1) * f;
        atual = 0;
      } else {
        total += (atual || 1) * f;
        atual = 0;
      }
    }
  }
  return total + atual;
}

/** Troca grupos de números por extenso por dígitos, sem mexer no resto. */
function numerosPorExtenso(t: string): string {
  const ws = t.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < ws.length; ) {
    if (ehNumPal(ws[i])) {
      const grupo = [ws[i]];
      let j = i + 1;
      while (j < ws.length && (ehNumPal(ws[j]) || (ws[j] === "e" && j + 1 < ws.length && ehNumPal(ws[j + 1])))) grupo.push(ws[j++]);
      out.push(String(palavrasParaNumero(grupo)));
      i = j;
    } else out.push(ws[i++]);
  }
  return out.join(" ");
}

type Tok = { k: "n"; v: number; s: string } | { k: "op"; v: "+" | "-" | "*" | "/" | "^" } | { k: "(" } | { k: ")" } | { k: "raiz" };

function tokenizar(t: string): Tok[] | null {
  const toks: Tok[] = [];
  let i = 0;
  while (i < t.length) {
    const c = t[i];
    if (c === " ") i++;
    else if (/\d/.test(c)) {
      const m = /^\d{1,3}(?:\.\d{3})+(?![\d,])|^\d+(?:[.,]\d+)?/.exec(t.slice(i));
      if (!m) return null;
      const bruto = m[0];
      const v = /^\d{1,3}(\.\d{3})+$/.test(bruto) ? Number(bruto.replace(/\./g, "")) : Number(bruto.replace(",", "."));
      toks.push({ k: "n", v, s: bruto });
      i += bruto.length;
    } else if (c === "+" || c === "-" || c === "*" || c === "/" || c === "^") {
      toks.push({ k: "op", v: c });
      i++;
    } else if (c === "(") (toks.push({ k: "(" }), i++);
    else if (c === ")") (toks.push({ k: ")" }), i++);
    else if (t.startsWith("raiz", i)) (toks.push({ k: "raiz" }), (i += 4));
    else return null;
  }
  return toks;
}

class Erro extends Error {}

function avaliar(toks: Tok[]): number {
  let p = 0;
  const olha = () => toks[p];
  const expr = (): number => {
    let v = termo();
    for (let t = olha(); t && t.k === "op" && (t.v === "+" || t.v === "-"); t = olha()) {
      p++;
      const r = termo();
      v = t.v === "+" ? v + r : v - r;
    }
    return v;
  };
  const termo = (): number => {
    let v = unario();
    for (let t = olha(); t && t.k === "op" && (t.v === "*" || t.v === "/"); t = olha()) {
      p++;
      const r = unario();
      if (t.v === "/" && r === 0) throw new Erro("zero");
      v = t.v === "*" ? v * r : v / r;
    }
    return v;
  };
  const unario = (): number => {
    const t = olha();
    if (t && t.k === "op" && (t.v === "-" || t.v === "+")) {
      p++;
      const v = unario();
      return t.v === "-" ? -v : v;
    }
    return potencia();
  };
  const potencia = (): number => {
    const b = atomo();
    const t = olha();
    if (t && t.k === "op" && t.v === "^") {
      p++;
      const e = unario();
      if (Math.abs(e) > 1000) throw new Erro("grande");
      return Math.pow(b, e);
    }
    return b;
  };
  const atomo = (): number => {
    const t = toks[p++];
    if (!t) throw new Erro("fim");
    if (t.k === "n") return t.v;
    if (t.k === "(") {
      const v = expr();
      if (toks[p++]?.k !== ")") throw new Erro("fecha");
      return v;
    }
    if (t.k === "raiz") {
      const v = atomo();
      if (v < 0) throw new Erro("raizneg");
      return Math.sqrt(v);
    }
    throw new Erro("inesperado");
  };
  const v = expr();
  if (p !== toks.length) throw new Erro("sobrou");
  return v;
}

const fmt = (n: number) => Number(n.toPrecision(12)).toLocaleString("pt-BR", { maximumFractionDigits: 10 });
const SIMB: Record<string, string> = { "+": "+", "-": "−", "*": "×", "/": "÷", "^": "^" };

/** Devolve a resposta formatada, ou null se a mensagem não for (só) uma conta. */
export function resolverMatematica(texto: string): string | null {
  if (texto.length > 200) return null;
  let t = sem(texto.toLowerCase()).replace(/[?!=]+\s*$/g, "").trim();
  // Pedidos comuns na frente da conta.
  t = t.replace(/^(?:oi|ola|max|maximus)[ ,]+/, "");
  t = t.replace(/^(?:por favor[ ,]*)?(?:me diga|me diz|diga|calcule|calcula|resolva|resolve|quanto (?:e|eh|vale|fica|da|sera)|qual (?:e )?o resultado d[eao]|qual (?:e )?a (?:conta|resposta) d[eao]|o que (?:e|eh)|quanto e que e)\s+/, "");
  t = t.replace(/^(?:a|o) (?:conta|resultado) (?:de )?/, "");
  t = t.replace(/\s+por favor$/, "");
  // Palavras de operação -> símbolos.
  t = t
    .replace(/(\d+(?:[.,]\d+)?)\s*(?:%|por ?cento)\s*de\s+/g, "($1/100)*")
    .replace(/\braiz (?:quadrada )?d[eao]\s+/g, "raiz ")
    .replace(/\bao quadrado\b/g, "^2")
    .replace(/\bao cubo\b/g, "^3")
    .replace(/\belevad[oa] (?:a |à |na )?(?:potencia )?/g, "^")
    .replace(/\bmultiplicad[oa] por\b|\bmultiplicar por\b|\bvezes\b|×|(?<=\d)\s*x\s*(?=[\d(])/g, "*")
    .replace(/\bdividid[oa] por\b|\bdividir por\b|÷|\bdividido\b/g, "/")
    .replace(/\bmais\b/g, "+")
    .replace(/\bmenos\b|−|–/g, "-")
    .replace(/\*\*/g, "^");
  t = numerosPorExtenso(t).replace(/\s+/g, " ");
  if (!/\d/.test(t)) return null;
  const toks = tokenizar(t);
  if (!toks || !toks.some((k) => k.k === "op" || k.k === "raiz")) return null;
  try {
    const r = avaliar(toks);
    if (!Number.isFinite(r) || Math.abs(r) > 1e15) return null;
    const exp = toks.map((k) => (k.k === "n" ? fmt(k.v) : k.k === "op" ? SIMB[k.v] : k.k === "raiz" ? "√" : k.k)).join(" ").replace(/\( /g, "(").replace(/ \)/g, ")").replace(/√ /g, "√");
    return `${exp} = **${fmt(r)}**`;
  } catch (e) {
    if (e instanceof Erro) return e.message === "zero" ? "Divisão por zero não existe: o resultado é indefinido." : e.message === "raizneg" ? "Não existe raiz quadrada real de número negativo." : null;
    return null;
  }
}
