import type { ProvedorId } from "./cerebroia";

/**
 * Inteligência do catálogo de modelos: o que cada nome costuma ser bom em fazer, qual tarefa a pergunta é e como ler a lista
 * viva de modelos de cada provedor. Tudo aqui é puro (sem rede) e serve de base ao roteamento por tarefa e à "descoberta" de modelos novos.
 *
 * As pontuações são heurísticas para ORDENAR candidatos pelo nome do modelo; não são resultado de benchmark.
 * Quem mede de verdade é a bateria de testes do Conselho (que roda no aparelho do usuário, com as chaves dele).
 */

export type Tarefa = "codigo" | "matematica" | "criativo" | "rapido" | "longo" | "geral";

const CODIGO = /\b(c[oó]digo|program|fun[cç][aã]o|script|bug|erro de compila|refator|python|javascript|typescript|java\b|c\+\+|rust|golang|\bsql\b|regex|api rest|algoritmo|stack ?trace|git\b|html|css|react|componente)\b|```/i;
const MATEMATICA = /\b(calcul|equa[cç][aã]o|integral|derivad|probabilidade|porcentagem|juros|matriz|teorema|prove|demonstr|logaritmo|raiz quadrada|f[oó]rmula|estat[ií]stic|resolva|quanto (?:[ée]|d[aá]|fica))|\d\s*[-+*/^×÷]\s*\d/i;
const CRIATIVO = /\b(hist[oó]ria|conto|poema|poesia|roteiro|letra de m[uú]sica|slogan|nome para|ideias? de|crie um texto|escreva uma? (?:carta|texto|post|legenda)|narrativa)\b/i;

/** Que tipo de pergunta é esta? Decide quais modelos chamar. Ordem: código e conta antes de "criativo" (um roteiro com código ainda é código). */
export function classificarTarefa(texto: string): Tarefa {
  const t = texto.trim();
  if (t.length > 6000) return "longo";
  if (CODIGO.test(t)) return "codigo";
  if (MATEMATICA.test(t)) return "matematica";
  if (CRIATIVO.test(t)) return "criativo";
  if (t.length < 60 && !/[?]/.test(t)) return "rapido";
  return "geral";
}

/** Modelos que não conversam em texto (visão pura, voz, vetores, moderação…): nunca entram no conselho. */
const NAO_CHAT = /embed|rerank|whisper|tts|speech|transcri|stt\b|guard|moderat|safeguard|image|diffusion|flux|stable-?diffusion|sdxl|video|vision-only|ocr|translate|m2m|nllb|\bvl\b|-vl-|-vl$|parse|reward|clip|bge|e5-|nv-embed|nemoretriever|riva|audio/i;
export const ehModeloDeChat = (id: string) => !NAO_CHAT.test(id);

/** Tamanho aproximado em bilhões de parâmetros, só para ordenar: lido do nome ("120b", "1t") ou estimado por família. */
const FAMILIAS: [RegExp, number][] = [
  [/kimi-k3/i, 2800],
  [/kimi-k2|kimi-k1/i, 1000],
  [/ling-.*1t|-1t\b/i, 1000],
  [/deepseek-v4|deepseek-v3|deepseek-r1/i, 700],
  [/nemotron-3.*ultra/i, 550],
  [/glm-[45]/i, 355],
  [/mistral-large/i, 300],
  [/magistral-medium|mistral-medium/i, 120],
  [/gemini.*(pro|flash-latest|3)/i, 200],
  [/gemini.*flash(?!-lite)/i, 100],
  [/qwen3.*coder/i, 480],
  [/llama-4/i, 400],
  [/gpt-oss-120b/i, 120],
  [/gpt-oss-20b/i, 20],
  [/command-a/i, 111],
];
export function porte(id: string): number {
  const t = id.match(/(\d+(?:\.\d+)?)\s*t(?![a-z])/i); // "1t", "2.8t"
  if (t && /[-_/:]\d+(?:\.\d+)?t\b/i.test(id)) return Math.round(Number(t[1]) * 1000);
  for (const [re, n] of FAMILIAS) if (re.test(id)) return n;
  const b = [...id.matchAll(/(?<![a-z0-9.])(\d+(?:\.\d+)?)b(?![a-z])/gi)].map((m) => Number(m[1])); // "550b-a55b": o primeiro é o total
  if (b.length) return b[0];
  return 30; // desconhecido: médio
}

const PEQUENO = /lite|nano|micro|mini|small|lightning|tiny|instant|\b(?:1|2|3|4|7|8)b\b|-(?:1|2|3|4|7|8)b\b|haiku|8b-instant|flash-8b/i;
const RACIOCINA = /gpt-oss|nemotron-3|deepseek|kimi.*think|thinking|reason|magistral|qwen3|qwq|-r1|\br1\b|ling-|glm-[45]|gemini.*(2\.5|3|pro)|o[134]-/i;

/** Força geral estimada (maior = melhor candidato). Não-chat fica em -Infinity. */
export function forca(id: string): number {
  if (!ehModeloDeChat(id)) return -Infinity;
  let n = Math.log2(Math.max(2, porte(id))) * 10;
  if (RACIOCINA.test(id)) n += 12;
  if (PEQUENO.test(id)) n -= 18;
  if (/preview|exp\b|experimental/i.test(id)) n -= 4; // some do ar sem aviso
  return Math.round(n);
}

/** Quanto este modelo serve para a tarefa (0 a 100): força geral mais o que o nome indica. */
export function afinidade(id: string, tarefa: Tarefa): number {
  const f = forca(id);
  if (f === -Infinity) return -Infinity;
  switch (tarefa) {
    case "codigo":
      return f + (/coder|codestral|devstral|code\b|qwen3|deepseek|gpt-oss|kimi|nemotron-3/i.test(id) ? 12 : 0) + (/coder|codestral|devstral/i.test(id) ? 14 : 0);
    case "matematica":
      return f + (RACIOCINA.test(id) ? 14 : -6) + (/coder/i.test(id) ? -8 : 0);
    case "criativo":
      return f + (/mistral|gemini|kimi|llama|gemma|command|claude/i.test(id) ? 10 : 0) + (/coder|gpt-oss/i.test(id) ? -6 : 0);
    case "longo":
      return f + (/gemini|nemotron-3|ling|kimi|llama-4|1m\b/i.test(id) ? 14 : 0);
    case "rapido":
      return 60 - Math.log2(Math.max(2, porte(id))) * 4 + (PEQUENO.test(id) || /flash|instant|20b|lightning/i.test(id) ? 20 : 0) + (/groq|cerebras/i.test(id) ? 0 : 0);
    default:
      return f;
  }
}

/** Ordena candidatos pelo que melhor serve à tarefa. Estável: empates ficam na ordem em que o usuário os deixou. */
export function ordenarPorTarefa<T extends { m: string }>(lista: T[], tarefa: Tarefa): T[] {
  return lista
    .map((x, i) => ({ x, i, a: afinidade(x.m, tarefa) }))
    .filter((y) => y.a !== -Infinity)
    .sort((a, b) => b.a - a.a || a.i - b.i)
    .map((y) => y.x);
}

/* ------------------------------------------------------------ catálogo vivo */

export type ModeloVivo = { id: string; /** grátis de verdade (OpenRouter: preço zero) ou coberto pela cota grátis do plano */ gratis: boolean; ctx?: number };

const str = (x: unknown) => (typeof x === "string" ? x : "");
const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : undefined);
const idOk = /^[A-Za-z0-9@._:/-]{1,80}$/;

/**
 * Lê a resposta de "listar modelos" de cada provedor para uma lista única. Aceita só o que parece um modelo de chat de texto,
 * com nome no formato que o resto do app valida. Nada daqui é confiável: é dado de fora.
 */
export function lerCatalogo(prov: ProvedorId, json: unknown): ModeloVivo[] {
  const j = json as { data?: unknown; result?: unknown; models?: unknown } | null;
  const bruto = Array.isArray(j?.data) ? j!.data : Array.isArray(j?.result) ? j!.result : Array.isArray(j?.models) ? j!.models : [];
  const out: ModeloVivo[] = [];
  const vistos = new Set<string>();
  for (const it of bruto as Record<string, unknown>[]) {
    if (!it || typeof it !== "object") continue;
    let id = str(it.id) || str(it.name);
    if (prov === "gemini") id = id.replace(/^models\//, "");
    if (!id || !idOk.test(id) || vistos.has(id) || !ehModeloDeChat(id)) continue;
    if (prov === "groq" && it.active === false) continue;
    if (prov === "mistral") {
      const cap = it.capabilities as { completion_chat?: unknown } | undefined;
      if (cap && cap.completion_chat === false) continue;
    }
    if (prov === "gemini" && !/gemini|gemma/i.test(id)) continue;
    if (prov === "cloudflare" && !id.startsWith("@cf/")) continue;
    const pr = it.pricing as { prompt?: unknown; completion?: unknown } | undefined;
    const gratis = prov === "openrouter" ? id.endsWith(":free") || (pr !== undefined && Number(str(pr.prompt)) === 0 && Number(str(pr.completion)) === 0 && /^[\d.]+$/.test(str(pr.prompt))) : true;
    vistos.add(id);
    out.push({ id, gratis, ...(num(it.context_length) ?? num(it.context_window) ?? num(it.inputTokenLimit) ? { ctx: (num(it.context_length) ?? num(it.context_window) ?? num(it.inputTokenLimit))! } : {}) });
  }
  return out;
}

/** Os melhores candidatos grátis de um provedor, do mais forte ao mais fraco. Roteadores de "qualquer modelo" ficam de fora. */
export function melhoresGratis(lista: ModeloVivo[], max: number): ModeloVivo[] {
  return lista
    .filter((m) => m.gratis && forca(m.id) !== -Infinity && !/^openrouter\/(?:free|auto)/.test(m.id))
    .sort((a, b) => forca(b.id) - forca(a.id))
    .slice(0, max);
}

/** Família do modelo ("nemotron", "kimi", "gpt-oss"…): conselho com vozes da mesma família é pouco mais que repetição. */
export function familia(id: string): string {
  const s = id.toLowerCase().replace(/^@cf\//, "").replace(/:free$/, "").split("/").pop() ?? "";
  const m = s.match(/^(nemotron|kimi|gpt-oss|deepseek|qwen|ling|gemini|gemma|llama|mistral|magistral|codestral|glm|granite|command|minimax)/);
  return m ? m[1] : s.replace(/[-_.]?\d.*$/, "") || s;
}

/** Palavras curtas de cada tarefa para o painel "Como pensei". */
export const ROTULO_TAREFA: Record<Tarefa, string> = { codigo: "código", matematica: "contas e lógica", criativo: "texto criativo", rapido: "conversa rápida", longo: "texto longo", geral: "pergunta geral" };

/** Orientação extra ao modelo, de acordo com a tarefa (vai no prompt de sistema). */
export const DICA_TAREFA: Record<Tarefa, string> = {
  codigo:
    "Tarefa de código: entregue código completo e que roda, no idioma pedido; explique em poucas linhas a decisão principal e os casos de borda. Não invente funções nem bibliotecas: se não tiver certeza de uma API ou versão, diga. Aponte onde o código pode falhar.",
  matematica:
    "Tarefa de contas e lógica: resolva passo a passo, com unidades; não arredonde antes do fim. Depois CONFIRA: substitua o resultado na pergunta ou refaça por outro caminho. Se duas formas derem resultados diferentes, descubra qual está errada antes de responder.",
  criativo: "Tarefa criativa: escolha uma voz e um ângulo claros, evite clichê e frase de efeito vazia, e entregue o texto pronto antes de qualquer comentário.",
  rapido: "Conversa curta: responda em uma ou duas frases, no tom natural de quem fala.",
  longo: "Texto longo: leia tudo antes de responder, cite o trecho em que cada afirmação se apoia e diga o que ficou de fora.",
  geral: "",
};
