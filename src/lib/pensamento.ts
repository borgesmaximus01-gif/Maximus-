import type { Pedaco } from "./llmstream";

/**
 * Alguns modelos de raciocínio (Nemotron, Qwen3, DeepSeek) escrevem o pensamento dentro do próprio texto, entre <think> e </think>.
 * Este separador, que funciona em fluxo (a marca pode chegar partida entre dois pedaços), manda o pensamento para "r" e
 * deixa em "d" só a resposta, para o raciocínio nunca vazar para a resposta final.
 */
export function separadorPensamento() {
  const ABRE = "<think>";
  const FECHA = "</think>";
  let dentro = false;
  let resto = "";
  const k = () => (dentro ? "r" : "d") as Pedaco["k"];
  return {
    push(s: string): Pedaco[] {
      resto += s;
      const out: Pedaco[] = [];
      for (;;) {
        const tag = dentro ? FECHA : ABRE;
        const i = resto.indexOf(tag);
        if (i >= 0) {
          if (i > 0) out.push({ k: k(), s: resto.slice(0, i) });
          resto = resto.slice(i + tag.length);
          dentro = !dentro;
          continue;
        }
        let guarda = 0; // um começo de marca no fim do pedaço pode ser completado pelo próximo
        for (let n = Math.min(tag.length - 1, resto.length); n > 0; n--) {
          if (tag.startsWith(resto.slice(-n))) {
            guarda = n;
            break;
          }
        }
        const solta = resto.slice(0, resto.length - guarda);
        if (solta) out.push({ k: k(), s: solta });
        resto = resto.slice(resto.length - guarda);
        return out;
      }
    },
    fim(): Pedaco[] {
      const out: Pedaco[] = resto ? [{ k: k(), s: resto }] : [];
      resto = "";
      return out;
    },
  };
}

/** Versão para texto inteiro (chamada sem fluxo): tira os blocos de pensamento. */
export const semPensamento = (t: string) => t.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, "").trim();
