/**
 * Calculadora segura: analisador de expressões por descida recursiva. Nunca usa eval nem Function.
 * Aceita + - * / ^ % ( ), números com ponto, constantes pi e e, e as funções abaixo.
 */
const FUNCOES: Record<string, (...a: number[]) => number> = {
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  ln: Math.log, log: Math.log10, log2: Math.log2, exp: Math.exp, floor: Math.floor, ceil: Math.ceil, round: Math.round,
  min: Math.min, max: Math.max, pow: Math.pow,
};
const CONST: Record<string, number> = { pi: Math.PI, e: Math.E };

export function calcular(expr: string): number {
  const t = expr.trim().toLowerCase().replace(/×/g, "*").replace(/÷/g, "/");
  if (!t || t.length > 300) throw new Error("Expressão vazia ou grande demais.");
  if (!/^[0-9a-z+\-*/^%().,\s]+$/.test(t)) throw new Error("A expressão tem caracteres não permitidos.");
  let i = 0;
  const espaco = () => {
    while (t[i] === " ") i++;
  };
  const prox = () => (espaco(), t[i]);
  function soma(): number {
    let v = produto();
    for (;;) {
      const c = prox();
      if (c === "+") (i++, (v += produto()));
      else if (c === "-") (i++, (v -= produto()));
      else return v;
    }
  }
  function produto(): number {
    let v = potencia();
    for (;;) {
      const c = prox();
      if (c === "*") (i++, (v *= potencia()));
      else if (c === "/") {
        i++;
        const d = potencia();
        if (d === 0) throw new Error("Divisão por zero.");
        v /= d;
      } else if (c === "%") (i++, (v %= potencia()));
      else return v;
    }
  }
  function potencia(): number {
    const base = unario();
    if (prox() === "^") {
      i++;
      return Math.pow(base, potencia()); // associa à direita
    }
    return base;
  }
  function unario(): number {
    const c = prox();
    if (c === "-") return (i++, -unario());
    if (c === "+") return (i++, unario());
    return atomo();
  }
  function atomo(): number {
    const c = prox();
    if (c === "(") {
      i++;
      const v = soma();
      if (prox() !== ")") throw new Error("Faltou fechar parêntese.");
      i++;
      return v;
    }
    const num = /^\d+(?:\.\d+)?(?:e[+-]?\d+)?|^\.\d+/.exec(t.slice(i));
    if (num && /\d|\./.test(c ?? "")) {
      i += num[0].length;
      return Number(num[0]);
    }
    const id = /^[a-z][a-z0-9]*/.exec(t.slice(i));
    if (!id) throw new Error(`Não entendi "${t.slice(i, i + 8)}".`);
    i += id[0].length;
    if (prox() === "(") {
      i++;
      const args: number[] = [];
      if (prox() !== ")") {
        for (;;) {
          args.push(soma());
          if (prox() === ",") i++;
          else break;
        }
      }
      if (prox() !== ")") throw new Error("Faltou fechar parêntese.");
      i++;
      const f = FUNCOES[id[0]];
      if (!f) throw new Error(`Função desconhecida: ${id[0]}.`);
      return f(...args);
    }
    if (id[0] in CONST) return CONST[id[0]];
    throw new Error(`Nome desconhecido: ${id[0]}.`);
  }
  const r = soma();
  if (prox() !== undefined) throw new Error(`Sobrou texto: "${t.slice(i, i + 8)}".`);
  if (!Number.isFinite(r)) throw new Error("O resultado não é um número finito.");
  return r;
}
