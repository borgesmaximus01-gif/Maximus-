import { umaLinha } from "../fabrica/texto";

/**
 * Estudo de conteúdo: pega uma amostra de vídeos (YouTube pela API, ou uma lista colada de TikTok, Shorts, Reels…)
 * e compara os que mais renderam com o resto da amostra. Tudo local e determinístico: nenhuma IA entra na conta.
 * Os números mostram o que anda junto com o sucesso na amostra; não provam o que causou o sucesso.
 */

export type Amostra = {
  id?: string;
  titulo: string;
  canal?: string;
  views: number;
  likes?: number;
  comentarios?: number;
  segundos?: number;
  /** data de publicação, ISO (aaaa-mm-dd...) */
  publicadoEm?: string;
  inscritos?: number;
  tags?: string[];
};

export const AMOSTRA_MIN = 8;
export const AMOSTRA_BOA = 20;
export const AMOSTRA_MAX = 300;

const num = (x: unknown, max = 1e12): number | undefined => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.min(Math.round(x), max) : undefined);

/** Descarta o que não confere e corta tamanhos: serve para dados vindos da API e de texto colado. */
export function limparAmostras(entrada: readonly unknown[]): Amostra[] {
  const out: Amostra[] = [];
  for (const e of entrada.slice(0, AMOSTRA_MAX)) {
    const o = e as Partial<Amostra> | null;
    if (!o || typeof o !== "object") continue;
    const titulo = umaLinha(o.titulo, 160);
    const views = num(o.views);
    if (!titulo || views === undefined) continue;
    const pub = typeof o.publicadoEm === "string" && /^\d{4}-\d{2}-\d{2}/.test(o.publicadoEm) && Number.isFinite(Date.parse(o.publicadoEm.slice(0, 10))) ? o.publicadoEm.slice(0, 10) : undefined;
    out.push({
      id: typeof o.id === "string" && /^[\w-]{1,40}$/.test(o.id) ? o.id : undefined,
      titulo,
      canal: o.canal ? umaLinha(o.canal, 80) : undefined,
      views,
      likes: num(o.likes),
      comentarios: num(o.comentarios),
      segundos: num(o.segundos, 86_400 * 2),
      publicadoEm: pub,
      inscritos: num(o.inscritos),
      tags: Array.isArray(o.tags) ? o.tags.slice(0, 20).map((t) => umaLinha(t, 40).toLowerCase()).filter(Boolean) : undefined,
    });
  }
  return out;
}

const DIA = 86_400_000;

/** Views por dia no ar (mínimo de 2 dias, para vídeo novo não parecer fenômeno). Sem data, usa as views. */
export function desempenho(a: Amostra, agora: number): number {
  const p = a.publicadoEm ? Date.parse(a.publicadoEm) : NaN;
  if (!Number.isFinite(p)) return a.views;
  return a.views / Math.max(2, (agora - p) / DIA);
}

const mediana = (xs: number[]): number | undefined => {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/* ------------------------------------------------------------ sinais do título */
type Sinal = { id: string; nome: string; testa: (t: string) => boolean; dica: (tema: string) => string };

const ALTAS = /\b[A-ZÀ-Ý]{4,}\b/;
export const SINAIS: readonly Sinal[] = [
  { id: "numero", nome: "número no título", testa: (t) => /\d/.test(t), dica: (x) => `5 erros comuns em ${x} (e como evitar)` },
  { id: "pergunta", nome: "título em forma de pergunta", testa: (t) => t.includes("?"), dica: (x) => `Por que ${x} parece difícil no começo?` },
  { id: "colchetes", nome: "colchetes ou parênteses", testa: (t) => /[[(].{2,}[\])]/.test(t), dica: (x) => `${x} para iniciantes (passo a passo)` },
  { id: "caixaalta", nome: "palavra inteira em maiúsculas", testa: (t) => ALTAS.test(t), dica: (x) => `O erro mais comum em ${x}` },
  { id: "emoji", nome: "emoji no título", testa: (t) => /\p{Extended_Pictographic}/u.test(t), dica: (x) => `${x}: comece por aqui` },
  { id: "curto", nome: "título curto (até 40 caracteres)", testa: (t) => t.length <= 40, dica: (x) => `${x} sem enrolação` },
  { id: "longo", nome: "título longo (60 caracteres ou mais)", testa: (t) => t.length >= 60, dica: (x) => `Tudo o que eu queria saber sobre ${x} antes de começar` },
  { id: "voce", nome: "fala direto com “você”", testa: (t) => /\b(você|voce|vc|seu|sua|seus|suas)\b/i.test(t), dica: (x) => `O que você precisa saber hoje sobre ${x}` },
  { id: "euexp", nome: "conta uma experiência em 1ª pessoa", testa: (t) => /\b(eu|meu|minha|fiz|testei|aprendi|descobri)\b/i.test(t), dica: (x) => `O que eu aprendi estudando ${x} (use só se for verdade)` },
  { id: "como", nome: "“como…” ou passo a passo", testa: (t) => /\b(como|passo a passo|guia|tutorial)\b/i.test(t), dica: (x) => `Como começar em ${x}: passo a passo` },
  { id: "erro", nome: "erro, mito ou alerta", testa: (t) => /\b(erro|erros|mito|mitos|pare de|nunca|cuidado|evite)\b/i.test(t), dica: (x) => `Mitos sobre ${x} que atrapalham você` },
];

export const FAIXAS: readonly { id: string; nome: string; de: number; ate: number }[] = [
  { id: "f30", nome: "até 30 s", de: 0, ate: 30 },
  { id: "f60", nome: "31 a 60 s", de: 31, ate: 60 },
  { id: "f180", nome: "1 a 3 min", de: 61, ate: 180 },
  { id: "f600", nome: "3 a 10 min", de: 181, ate: 600 },
  { id: "f1200", nome: "10 a 20 min", de: 601, ate: 1200 },
  { id: "fmais", nome: "mais de 20 min", de: 1201, ate: Infinity },
];

const PARADAS = new Set(
  "para como mais isso essa esse esta este você voce uma uns umas com sem por dos das nas nos que quem onde quando muito muita pelo pela entre sobre depois antes ainda também tudo todo toda todos todas fazer fazendo vamos você vídeo video the and for with from your this that what how".split(" "),
);
const palavrasDe = (t: string) => [...new Set(t.toLowerCase().normalize("NFC").match(/[\p{L}]{4,}/gu) ?? [])].filter((p) => !PARADAS.has(p));

/* ------------------------------------------------------------------ estudo */
export type Estudo = {
  nome: string;
  origem: "youtube" | "importado";
  criadoEm: string;
  n: number;
  /** frases de lição já escritas, prontas para ler */
  licoes: string[];
  /** ids dos sinais de título que ficaram mais comuns entre os campeões */
  ganhadores: string[];
  titulosTop: { titulo: string; canal?: string; views: number }[];
  palavras: string[];
  tags: string[];
  /** mediana de duração dos campeões, em segundos */
  duracaoTop?: number;
};

const pct = (x: number) => `${Math.round(x * 100)}%`;
const min = (s: number) => (s < 90 ? `${Math.round(s)} s` : `${Math.round(s / 60)} min`);
const milhar = (x: number) => Math.round(x).toLocaleString("pt-BR");

/**
 * Compara o quarto de cima (por views por dia) com o resto e escreve as lições.
 * Com menos de AMOSTRA_MIN vídeos não tira conclusão; entre AMOSTRA_MIN e AMOSTRA_BOA avisa que é só indício.
 */
export function analisar(entrada: readonly Amostra[], nome: string, origem: Estudo["origem"], agora = Date.now(), tema = ""): Estudo {
  const todos = limparAmostras(entrada);
  const n = todos.length;
  const base: Estudo = { nome: umaLinha(nome, 80) || "Estudo", origem, criadoEm: new Date(agora).toISOString().slice(0, 10), n, licoes: [], ganhadores: [], titulosTop: [], palavras: [], tags: [] };
  if (n < AMOSTRA_MIN) {
    base.licoes = [`Só ${n} ${n === 1 ? "vídeo" : "vídeos"} na amostra. Com menos de ${AMOSTRA_MIN} não dá para comparar com sentido: junte ao menos ${AMOSTRA_BOA}.`];
    return base;
  }
  const pontuado = todos.map((a) => ({ a, p: desempenho(a, agora) })).sort((x, y) => y.p - x.p);
  const nTop = Math.max(3, Math.ceil(n / 4));
  const top = pontuado.slice(0, nTop).map((x) => x.a);
  const resto = pontuado.slice(nTop).map((x) => x.a);
  base.titulosTop = top.slice(0, 10).map((a) => ({ titulo: a.titulo, canal: a.canal, views: a.views }));
  const L: string[] = [];
  if (n < AMOSTRA_BOA) L.push(`Amostra pequena (${n} vídeos): leia o que vem abaixo como indício, não como regra.`);
  L.push(`Comparei os ${top.length} que mais renderam (views por dia) com os outros ${resto.length}.`);

  // sinais do título
  const diffs: { s: Sinal; pt: number; pr: number }[] = [];
  for (const s of SINAIS) {
    const pt = top.filter((a) => s.testa(a.titulo)).length / top.length;
    const pr = resto.length ? resto.filter((a) => s.testa(a.titulo)).length / resto.length : 0;
    if (Math.abs(pt - pr) >= 0.2) diffs.push({ s, pt, pr });
  }
  diffs.sort((x, y) => Math.abs(y.pt - y.pr) - Math.abs(x.pt - x.pr));
  for (const d of diffs.slice(0, 5)) {
    const mais = d.pt > d.pr;
    L.push(`${mais ? "Mais comum" : "Menos comum"} entre os campeões: ${d.s.nome} (${pct(d.pt)} deles, contra ${pct(d.pr)} do resto).`);
    if (mais) base.ganhadores.push(d.s.id);
  }
  if (!diffs.length) L.push("Nenhum sinal de título separou os campeões do resto de forma clara. Nesta amostra, o que pesou foi o assunto e o canal, não a forma do título.");

  // duração
  const comDur = pontuado.filter((x) => x.a.segundos !== undefined && x.a.segundos > 0);
  if (comDur.length >= AMOSTRA_MIN) {
    const mt = mediana(top.filter((a) => a.segundos).map((a) => a.segundos as number));
    const mr = mediana(resto.filter((a) => a.segundos).map((a) => a.segundos as number));
    if (mt !== undefined) {
      base.duracaoTop = Math.round(mt);
      L.push(`Duração típica dos campeões: ${min(mt)}${mr !== undefined ? ` (o resto: ${min(mr)})` : ""}.`);
    }
    const melhor = FAIXAS.map((f) => {
      const xs = comDur.filter((x) => (x.a.segundos as number) >= f.de && (x.a.segundos as number) <= f.ate);
      return { f, k: xs.length, m: mediana(xs.map((x) => x.p)) ?? 0 };
    })
      .filter((x) => x.k >= 3)
      .sort((x, y) => y.m - x.m)[0];
    if (melhor) L.push(`A faixa de duração que mais rendeu por dia foi ${melhor.f.nome} (mediana de ${milhar(melhor.m)} views por dia, em ${melhor.k} vídeos).`);
  }

  // palavras e tags
  const temaPal = new Set(palavrasDe(tema));
  const cont = (lista: Amostra[], f: (a: Amostra) => string[]) => {
    const m = new Map<string, number>();
    for (const a of lista) for (const p of f(a)) m.set(p, (m.get(p) ?? 0) + 1);
    return m;
  };
  const pt = cont(top, (a) => palavrasDe(a.titulo));
  const pr = cont(resto, (a) => palavrasDe(a.titulo));
  base.palavras = [...pt.entries()]
    .filter(([p, c]) => c >= 2 && !temaPal.has(p) && c / top.length > (pr.get(p) ?? 0) / Math.max(1, resto.length))
    .sort((x, y) => y[1] - x[1])
    .slice(0, 12)
    .map(([p]) => p);
  if (base.palavras.length) L.push(`Palavras que se repetem nos títulos dos campeões: ${base.palavras.join(", ")}.`);
  const tg = cont(top, (a) => a.tags ?? []);
  base.tags = [...tg.entries()]
    .filter(([, c]) => c >= 2)
    .sort((x, y) => y[1] - x[1])
    .slice(0, 12)
    .map(([p]) => p);
  if (base.tags.length) L.push(`Marcadores (tags) mais usados pelos campeões: ${base.tags.join(", ")}.`);

  // engajamento
  const taxa = (xs: Amostra[]) => mediana(xs.filter((a) => a.likes !== undefined && a.views > 0).map((a) => (a.likes as number) / a.views));
  const tt = taxa(top);
  const tr = taxa(resto);
  if (tt !== undefined && tr !== undefined) L.push(`Curtidas por view: ${(tt * 100).toFixed(1).replace(".", ",")}% nos campeões e ${(tr * 100).toFixed(1).replace(".", ",")}% no resto.`);

  // furaram a bolha
  const furos = todos.filter((a) => a.inscritos !== undefined && a.inscritos > 0 && a.views >= 1000 && a.views / a.inscritos >= 3).sort((x, y) => y.views / (y.inscritos as number) - x.views / (x.inscritos as number));
  if (furos.length)
    L.push(`${furos.length} ${furos.length === 1 ? "vídeo teve" : "vídeos tiveram"} mais de 3 vezes as views do número de inscritos do canal; o assunto atraiu gente de fora. Veja: ${furos.slice(0, 3).map((a) => `“${a.titulo}”`).join("; ")}.`);

  base.licoes = L;
  return base;
}

/** Lição curta para entregar à IA: só o essencial, em uma linha por item, dentro de um limite de tamanho. */
export function resumoParaIA(estudos: readonly Estudo[], max = 1500): string {
  const partes: string[] = [];
  for (const e of estudos.slice(0, 3)) {
    if (e.n < AMOSTRA_MIN) continue;
    const l = [`Estudo “${e.nome}” (${e.n} vídeos, ${e.origem === "youtube" ? "YouTube" : "lista importada"}):`];
    for (const x of e.licoes.filter((y) => !y.startsWith("Comparei") && !y.startsWith("Amostra pequena")).slice(0, 6)) l.push(`- ${x}`);
    if (e.titulosTop.length) l.push(`- Exemplos de títulos que renderam (só para sentir o estilo): ${e.titulosTop.slice(0, 4).map((t) => `“${t.titulo}”`).join("; ")}`);
    partes.push(l.join("\n"));
  }
  return partes.join("\n").replace(/[<>]/g, "").slice(0, max);
}

/** Sugestões de título que aplicam o que ganhou na amostra ao tema do usuário (modelos, não cópias). */
export function titulosComPadroes(tema: string, ganhadores: readonly string[], maximo = 6): string[] {
  const t = umaLinha(tema, 80).toLowerCase();
  if (t.length < 3) return [];
  const feitos = SINAIS.filter((s) => ganhadores.includes(s.id)).map((s) => s.dica(t));
  return feitos.slice(0, maximo);
}
