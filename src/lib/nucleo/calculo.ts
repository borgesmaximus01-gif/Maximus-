/**
 * Calculadora exata para o agente: analisador de expressões por descida recursiva (sem `eval` nem `Function`, que a CSP e o bom
 * senso proíbem). Aceita + - * / ^ %, parênteses, menos unário, funções (sqrt, abs, round, floor, ceil, min, max, pow, log, ln,
 * sin, cos, tan) e as constantes pi e e. Número com vírgula decimal ("3,5") também vale.
 */
export class ErroCalculo extends Error {}

type Tok = { t: "n"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };

const FUNCOES: Record<string, (...a: number[]) => number> = {
  sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil, min: Math.min, max: Math.max, pow: Math.pow, log: Math.log10, ln: Math.log, sin: Math.sin, cos: Math.cos, tan: Math.tan,
};
const ARIDADE: Record<string, [number, number]> = { sqrt: [1, 1], abs: [1, 1], round: [1, 1], floor: [1, 1], ceil: [1, 1], min: [1, 8], max: [1, 8], pow: [2, 2], log: [1, 1], ln: [1, 1], sin: [1, 1], cos: [1, 1], tan: [1, 1] };

function tokenizar(src: string): Tok[] {
  const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/\bx\b/gi, "*");
  const out: Tok[] = [];
  /** dentro dos parênteses de uma função a vírgula separa argumentos (decimal, só com ponto); fora dela, "3,5" é decimal */
  const pilha: ("f" | "g")[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) i++;
    else if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(s[i + 1] ?? ""))) {
      const dentroDeFuncao = pilha[pilha.length - 1] === "f";
      const m = (dentroDeFuncao ? /^\d+(?:\.\d+)?(?:e[+-]?\d+)?|^\.\d+/i : /^\d+(?:[.,]\d+)?(?:e[+-]?\d+)?|^\.\d+/i).exec(s.slice(i))!;
      out.push({ t: "n", v: Number(m[0].replace(",", ".")) });
      i += m[0].length;
    } else if (/[a-z]/i.test(c)) {
      const m = /^[a-z]+/i.exec(s.slice(i))!;
      out.push({ t: "id", v: m[0].toLowerCase() });
      i += m[0].length;
    } else if ("+-*/^%(),;".includes(c)) {
      if (c === "(") pilha.push(out[out.length - 1]?.t === "id" ? "f" : "g");
      else if (c === ")") pilha.pop();
      out.push({ t: "op", v: c === ";" ? "," : c });
      i++;
    } else throw new ErroCalculo(`Caractere não aceito: "${c}".`);
  }
  return out;
}

export function avaliar(expressao: string): number {
  if (expressao.length > 200) throw new ErroCalculo("Expressão longa demais (máximo 200 caracteres).");
  const toks = tokenizar(expressao);
  let p = 0;
  let prof = 0;
  const olha = () => toks[p];
  const op = (v: string) => olha()?.t === "op" && (olha() as { v: string }).v === v;
  const checa = (n: number) => {
    if (!Number.isFinite(n)) throw new ErroCalculo("O resultado não é um número finito (divisão por zero ou valor grande demais).");
    return n;
  };

  function soma(): number {
    let v = produto();
    while (op("+") || op("-")) {
      const o = (toks[p++] as { v: string }).v;
      const r = produto();
      v = o === "+" ? v + r : v - r;
    }
    return checa(v);
  }
  function produto(): number {
    let v = unario();
    while (op("*") || op("/") || op("%")) {
      const o = (toks[p++] as { v: string }).v;
      const r = unario();
      if ((o === "/" || o === "%") && r === 0) throw new ErroCalculo("Divisão por zero.");
      v = o === "*" ? v * r : o === "/" ? v / r : v % r;
    }
    return checa(v);
  }
  // o menos unário pega MENOS que a potência: -2^2 = -4, e 2^-1 = 0,5
  function unario(): number {
    if (op("-")) {
      p++;
      return -unario();
    }
    if (op("+")) {
      p++;
      return unario();
    }
    return potencia();
  }
  function potencia(): number {
    const base = atomo();
    if (op("^")) {
      p++;
      return checa(Math.pow(base, unario())); // associa à direita
    }
    return base;
  }
  function atomo(): number {
    if (++prof > 50) throw new ErroCalculo("Parênteses demais.");
    const t = toks[p++];
    if (!t) throw new ErroCalculo("A expressão terminou antes da hora.");
    let v: number;
    if (t.t === "n") v = t.v;
    else if (t.t === "id") {
      if (t.v === "pi") v = Math.PI;
      else if (t.v === "e") v = Math.E;
      else if (FUNCOES[t.v]) {
        if (!op("(")) throw new ErroCalculo(`Falta "(" depois de ${t.v}.`);
        p++;
        const args: number[] = [];
        if (!op(")")) {
          args.push(soma());
          while (op(",")) {
            p++;
            args.push(soma());
          }
        }
        if (!op(")")) throw new ErroCalculo('Falta ")".');
        p++;
        const [mn, mx] = ARIDADE[t.v];
        if (args.length < mn || args.length > mx) throw new ErroCalculo(`${t.v} espera ${mn === mx ? mn : `${mn} a ${mx}`} argumento(s).`);
        v = FUNCOES[t.v](...args);
      } else throw new ErroCalculo(`Não conheço "${t.v}".`);
    } else if (t.v === "(") {
      v = soma();
      if (!op(")")) throw new ErroCalculo('Falta ")".');
      p++;
    } else throw new ErroCalculo(`Símbolo inesperado: "${t.v}".`);
    prof--;
    // porcentagem logo depois do número: 15% = 0,15 (só quando não é seguida de operando, senão é resto)
    const seguinte = toks[p + 1];
    if (op("%") && (seguinte === undefined || (seguinte.t === "op" && ["+", "-", ")", ","].includes(seguinte.v)))) {
      p++;
      v = v / 100;
    }
    return checa(v);
  }

  if (!toks.length) throw new ErroCalculo("Expressão vazia.");
  const r = soma();
  if (p < toks.length) throw new ErroCalculo(`Sobrou algo no fim da expressão: "${(toks[p] as { v: unknown }).v}".`);
  return Math.round(r * 1e10) / 1e10;
}
