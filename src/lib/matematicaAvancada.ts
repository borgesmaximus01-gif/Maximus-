/**
 * Adaptador de Math.js (Apache-2.0) para o Maximus: unidades, matrizes, trigonometria, números complexos e estatística,
 * exatos e sem modelo de linguagem. Carregado sob demanda (não pesa na home). A entrada é só texto matemático:
 * lista de caracteres, tamanho limitado e as funções que criam/importam coisas ficam DESLIGADAS (como o manual do Math.js recomenda).
 */
const PERMITIDO = /^[0-9A-Za-z_+\-*/^().,;:\[\]\s=<>!%'"°πΩµ]+$/u;
const PROIBIDAS = ["import", "createUnit", "evaluate", "parse", "simplify", "derivative", "resolve", "reviver", "compile", "chain", "typed", "config", "help", "eval", "function", "Function", "constructor", "prototype", "__proto__"];

type Math = { evaluate: (e: string) => unknown; format: (v: unknown, o?: unknown) => string };
let cache: Promise<Math> | null = null;

async function carregar(): Promise<Math> {
  cache ??= import("mathjs").then((m) => {
    const mj = m.create(m.all, {});
    const bloqueada = () => { throw new Error("função desligada por segurança"); };
    const original = mj.evaluate.bind(mj);
    mj.import({ import: bloqueada, createUnit: bloqueada, evaluate: bloqueada, parse: bloqueada, simplify: bloqueada, derivative: bloqueada, resolve: bloqueada }, { override: true });
    return { evaluate: (e: string) => original(e), format: (v: unknown, o?: unknown) => mj.format(v as never, o as never) } as Math;
  });
  return cache;
}

/** "converta 5 km para m" -> "5 km to m". Só mexe na forma de pedir; o cálculo é do Math.js. */
export function normalizar(texto: string): string {
  let t = texto.trim().replace(/[?!.]+$/g, "");
  t = t.replace(/^(?:por favor[ ,]*)?(?:calcule|calcula|converta|converter|quanto (?:é|e|vale|fica)|resolva|me diga)\s+/i, "");
  t = t.replace(/\s+(?:para|em|pra)\s+(?=[A-Za-zµΩ°])/i, " to ");
  if (!/[\[(]/.test(t)) t = t.replace(/(\d),(\d)/g, "$1.$2"); // vírgula decimal pt-BR só fora de matrizes/funções (lá a vírgula separa colunas/argumentos)
  t = t.replace(/\bdeterminante d[eao]\s+/i, "det(").replace(/\binversa d[eao]\s+/i, "inv(").replace(/\btransposta d[eao]\s+/i, "transpose(");
  const abre = (t.match(/\(/g) ?? []).length - (t.match(/\)/g) ?? []).length;
  if (abre > 0) t += ")".repeat(abre);
  return t;
}

export type ResultadoAvancado = { ok: true; expressao: string; resultado: string } | { ok: false; motivo: string };

export async function calcularAvancado(texto: string): Promise<ResultadoAvancado> {
  if (texto.length > 300) return { ok: false, motivo: "expressão grande demais (máximo 300 caracteres)" };
  const e = normalizar(texto);
  if (!e || !PERMITIDO.test(e)) return { ok: false, motivo: "só aceito texto matemático (números, unidades, matrizes e funções)" };
  const palavras = e.match(/[A-Za-z_][A-Za-z_0-9]*/g) ?? [];
  const ruim = palavras.find((p) => PROIBIDAS.includes(p));
  if (ruim) return { ok: false, motivo: `"${ruim}" não é permitido aqui` };
  try {
    const mj = await carregar();
    const v = mj.evaluate(e);
    if (typeof v === "function" || v === undefined) return { ok: false, motivo: "a expressão não produz um valor" };
    return { ok: true, expressao: e, resultado: mj.format(v, { precision: 12 }) };
  } catch (err) {
    return { ok: false, motivo: err instanceof Error ? err.message.slice(0, 120) : "não consegui calcular" };
  }
}
