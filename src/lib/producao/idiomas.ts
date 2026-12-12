/** Idiomas da produção de vídeo. Cada idioma tem a sua versão, o seu canal e o seu pacote: nada é misturado. */

export const IDIOMAS = ["pt", "en", "es"] as const;
export type Idioma = (typeof IDIOMAS)[number];

export type InfoIdioma = {
  nome: string;
  /** etiqueta BCP 47 (vai para o navegador, o arquivo de legenda e o manifesto) */
  locale: string;
  /** palavras faladas por segundo: estimativa de ritmo de narração, não medida */
  ritmo: number;
  /** código de voz do espeak-ng (motor aberto usado no script local) */
  espeak: string;
};

export const INFO: Record<Idioma, InfoIdioma> = {
  pt: { nome: "Português", locale: "pt-BR", ritmo: 2.5, espeak: "pt-br" },
  en: { nome: "English", locale: "en-US", ritmo: 2.6, espeak: "en-us" },
  es: { nome: "Español", locale: "es-ES", ritmo: 2.8, espeak: "es" },
};

export const ehIdioma = (x: unknown): x is Idioma => typeof x === "string" && (IDIOMAS as readonly string[]).includes(x);

/** Palavras típicas de cada idioma. As fortes quase não existem nos outros dois; as fracas existem, mas pesam pouco. */
const FORTES: Record<Idioma, ReadonlySet<string>> = {
  pt: new Set("não você são está também então isso muito pelo pela nos nas aos às seu sua seus suas porque quando depois ainda já mas ou ele ela eles elas nós têm vou uma dos das com".split(" ")),
  en: new Set("the and is are you your to of that with this it in on be not have has was will can from they we what when how why or but just about more into than then there their if so do does for".split(" ")),
  es: new Set("el los las una es son están también entonces eso muy del sus su más con pero ya todavía cuando porque después antes hasta tiene tienen fue voy nosotros ellos ellas usted ustedes qué cómo y lo hacer".split(" ")),
};
const FRACAS: Record<Idioma, ReadonlySet<string>> = {
  pt: new Set("o a os as um do da de em na no é para como mais ao se que".split(" ")),
  en: new Set("a an as at by".split(" ")),
  es: new Set("la un de en al por para como que se no".split(" ")),
};
const PESO_CARACTER: Record<Idioma, RegExp> = { pt: /[ãõçê]/g, en: /(?!)/g, es: /[ñ¿¡í]/g };

function pontuar(texto: string, ts: readonly string[]): Record<Idioma, number> {
  const p: Record<Idioma, number> = { pt: 0, en: 0, es: 0 };
  for (const w of ts) {
    for (const i of IDIOMAS) {
      if (FORTES[i].has(w)) p[i] += 1;
      else if (FRACAS[i].has(w)) p[i] += 0.25;
    }
  }
  for (const i of IDIOMAS) p[i] += (texto.toLowerCase().match(PESO_CARACTER[i]) ?? []).length * 1.5;
  return p;
}

export type Deteccao = { idioma: Idioma | null; confianca: number; pontos: Record<Idioma, number>; palavras: number };

const tokens = (t: string) => t.toLowerCase().normalize("NFC").replace(/https?:\/\/\S+/g, " ").match(/[\p{L}]+/gu) ?? [];

/**
 * Descobre em que idioma um texto está, contando palavras típicas de cada idioma.
 * É uma heurística: com menos de 12 palavras ou empate devolve `idioma: null` em vez de chutar.
 */
export function detectarIdioma(texto: string): Deteccao {
  const ts = tokens(texto);
  const pontos = pontuar(texto, ts);
  const ordem = [...IDIOMAS].sort((a, b) => pontos[b] - pontos[a]);
  const [a, b] = ordem;
  const total = pontos.pt + pontos.en + pontos.es;
  if (ts.length < 12 || total < 3 || pontos[a] - pontos[b] < Math.max(1.5, pontos[a] * 0.25)) return { idioma: null, confianca: 0, pontos, palavras: ts.length };
  return { idioma: a, confianca: Math.round((pontos[a] / total) * 100) / 100, pontos, palavras: ts.length };
}

/** Linhas que parecem estar em outro idioma que não o esperado (só julga linhas com 6 palavras ou mais). */
export function linhasDeOutroIdioma(linhas: readonly string[], esperado: Idioma): { n: number; linha: string; idioma: Idioma }[] {
  const out: { n: number; linha: string; idioma: Idioma }[] = [];
  linhas.forEach((linha, i) => {
    const ts = tokens(linha);
    if (ts.length < 6) return;
    const p = pontuar(linha, ts);
    const melhor = [...IDIOMAS].sort((a, b) => p[b] - p[a])[0];
    if (melhor !== esperado && p[melhor] >= 2 && p[melhor] >= p[esperado] + 2) out.push({ n: i + 1, linha, idioma: melhor });
  });
  return out;
}
