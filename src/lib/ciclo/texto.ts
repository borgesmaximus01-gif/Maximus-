/** Tira o raciocínio (<think>…</think>) e acha o primeiro objeto JSON de uma resposta. */
export const semPensamentoTexto = (s: string) => s.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/^[\s\S]*<\/think>/, "").trim();

export function extrairJson(s: string): Record<string, unknown> | null {
  const t = s.replace(/```(?:json)?/gi, "");
  for (let i = t.indexOf("{"); i >= 0; i = t.indexOf("{", i + 1)) {
    let prof = 0;
    let str = false;
    for (let j = i; j < t.length; j++) {
      const c = t[j];
      if (str) {
        if (c === "\\") j++;
        else if (c === '"') str = false;
      } else if (c === '"') str = true;
      else if (c === "{") prof++;
      else if (c === "}" && --prof === 0) {
        try {
          const o = JSON.parse(t.slice(i, j + 1));
          if (o && typeof o === "object" && !Array.isArray(o)) return o as Record<string, unknown>;
        } catch {
          /* tenta o próximo { */
        }
        break;
      }
    }
  }
  return null;
}
