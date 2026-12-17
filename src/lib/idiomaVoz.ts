/** Idiomas de voz: português, inglês e espanhol. Reconhecimento usa o idioma escolhido; a fala usa o idioma DETECTADO no texto. */
export const IDIOMAS = { pt: "pt-BR", en: "en-US", es: "es-ES" } as const;
export type Idioma = keyof typeof IDIOMAS;
const CHAVE = "maximus.voz.idioma.v1";

const PALAVRAS: Record<Idioma, string[]> = {
  pt: ["que", "não", "uma", "para", "com", "você", "está", "isso", "mais", "são", "também", "como", "mas", "foi", "seu"],
  en: ["the", "and", "you", "that", "with", "for", "are", "this", "have", "not", "your", "what", "from", "will", "can"],
  es: ["que", "los", "las", "una", "para", "con", "por", "pero", "está", "esto", "más", "como", "usted", "también", "del"],
};
/** Contagem de palavras funcionais; empate ou pouca evidência → português (idioma padrão do app). */
export function detectarIdioma(texto: string): Idioma {
  const w = texto.toLowerCase().match(/[\p{L}]+/gu) ?? [];
  if (w.length < 3) return "pt";
  const conj = new Set(w);
  const pts = (Object.keys(PALAVRAS) as Idioma[]).map((i) => [i, PALAVRAS[i].filter((p) => conj.has(p)).length] as const);
  // "que", "para", "con"… existem em pt e es; acento e letras típicas desempatam
  const t = texto.toLowerCase();
  const bonus: Record<Idioma, number> = { pt: /[ãõ]|ção|nh|lh/.test(t) ? 2 : 0, es: /[ñ¿¡]|ción|ll/.test(t) ? 2 : 0, en: 0 };
  const rank = pts.map(([i, n]) => [i, n + bonus[i]] as const).sort((a, b) => b[1] - a[1]);
  return rank[0][1] === 0 || rank[0][1] === rank[1][1] ? "pt" : rank[0][0];
}
export function lerIdiomaVoz(): Idioma {
  try {
    const v = localStorage.getItem(CHAVE);
    return v === "en" || v === "es" ? v : "pt";
  } catch {
    return "pt";
  }
}
export const salvarIdiomaVoz = (i: Idioma) => localStorage.setItem(CHAVE, i);
/** Escolhe a voz do sistema que fala o idioma (o navegador não informa gênero de forma confiável, então isso não é filtrado). */
export function escolherVoz<V extends { lang: string }>(vozes: V[], idioma: Idioma): V | undefined {
  const l = idioma;
  const doIdioma = vozes.filter((v) => v.lang.toLowerCase().startsWith(l));
  return doIdioma.find((v) => v.lang.toLowerCase() === IDIOMAS[idioma].toLowerCase()) ?? doIdioma[0];
}
