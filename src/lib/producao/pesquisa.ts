import { umaLinha } from "../fabrica/texto";
import { IDIOMAS, type Idioma } from "./idiomas";

/**
 * Pesquisa de tema por meios permitidos: fontes que VOCÊ registra (com endereço, data e o que ela mostra) e a amostra do
 * Estudo de conteúdo, que vem da API oficial do YouTube. Nada aqui raspa TikTok, YouTube ou site algum, e nada inventa dado.
 * A validação diz se há evidência mínima para produzir; não prevê audiência nem renda.
 */

export const TIPOS_FONTE = ["primaria", "reportagem", "pesquisa", "demanda", "outra"] as const;
export type TipoFonte = (typeof TIPOS_FONTE)[number];
export const NOME_TIPO: Record<TipoFonte, string> = { primaria: "Fonte primária (documento, dado oficial)", reportagem: "Reportagem ou artigo assinado", pesquisa: "Estudo ou pesquisa", demanda: "Sinal de demanda (buscas, vídeos, perguntas)", outra: "Outra" };

export type Fonte = {
  id: string;
  titulo: string;
  /** https://… (obrigatório): de onde a informação foi tirada */
  url: string;
  /** data em que a fonte foi publicada (aaaa-mm-dd) */
  data: string;
  /** data em que VOCÊ a consultou (aaaa-mm-dd) */
  consultadaEm: string;
  tipo: TipoFonte;
  idioma: Idioma | "";
  /** o que a fonte mostra, nas suas palavras (não cole o texto dela) */
  resumo: string;
};

const DATA = /^\d{4}-\d{2}-\d{2}$/;
export const dataValida = (s: string) => DATA.test(s) && Number.isFinite(Date.parse(s)) && new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;

export function dominio(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return null;
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

export type ErroFonte = { campo: keyof Fonte; msg: string };

/** O que falta ou está errado na fonte. Lista vazia = fonte aceita. `hoje` é aaaa-mm-dd. */
export function validarFonte(f: Fonte, hoje: string): ErroFonte[] {
  const e: ErroFonte[] = [];
  if (!umaLinha(f.titulo, 160)) e.push({ campo: "titulo", msg: "Dê um título à fonte." });
  if (!dominio(f.url)) e.push({ campo: "url", msg: "Use o endereço completo da fonte, começando com https://." });
  if (!dataValida(f.data)) e.push({ campo: "data", msg: "Informe a data de publicação da fonte (aaaa-mm-dd)." });
  else if (f.data > hoje) e.push({ campo: "data", msg: "A data de publicação está no futuro." });
  if (!dataValida(f.consultadaEm)) e.push({ campo: "consultadaEm", msg: "Informe quando você consultou a fonte (aaaa-mm-dd)." });
  if (umaLinha(f.resumo, 400).split(" ").filter(Boolean).length < 6) e.push({ campo: "resumo", msg: "Diga, com suas palavras e em pelo menos 6 palavras, o que a fonte mostra." });
  return e;
}

export const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export type Ideia = { id: string; titulo: string; angulo: string; fontes: string[] };

export type Criterio = { chave: string; ok: boolean; texto: string };
export type Validacao = { veredito: "validada" | "parcial" | "fraca"; criterios: Criterio[] };

const palavras = (t: string) => new Set((t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").match(/[a-z0-9]{4,}/g) ?? []));
/** Quanto do texto menor está dentro do outro, de 0 a 1 (palavras com 4 letras ou mais). */
export function parecido(a: string, b: string): number {
  const x = palavras(a);
  const y = palavras(b);
  if (!x.size || !y.size) return 0;
  let c = 0;
  for (const w of x) if (y.has(w)) c++;
  return c / Math.min(x.size, y.size);
}

/**
 * Validação de ideia por critérios que dá para conferir. Só conta fonte aceita por `validarFonte`.
 * "Validada" = há evidência mínima para escrever o roteiro; não quer dizer que o vídeo terá público.
 */
export function validarIdeia(ideia: Ideia, fontes: readonly Fonte[], hoje: string): Validacao {
  const usadas = fontes.filter((f) => ideia.fontes.includes(f.id) && validarFonte(f, hoje).length === 0);
  const doms = new Set(usadas.map((f) => dominio(f.url)));
  const recente = usadas.some((f) => diasEntre(f.data, hoje) <= 365);
  const demanda = usadas.some((f) => f.tipo === "demanda");
  const solida = usadas.some((f) => f.tipo === "primaria" || f.tipo === "pesquisa" || f.tipo === "reportagem");
  const angulo = umaLinha(ideia.angulo, 300);
  const proprio = angulo.split(" ").filter(Boolean).length >= 8 && usadas.every((f) => parecido(angulo, f.titulo) < 0.6);
  const criterios: Criterio[] = [
    { chave: "fontes", ok: doms.size >= 2, texto: "Pelo menos 2 fontes válidas de sites diferentes." },
    { chave: "solida", ok: solida, texto: "Pelo menos uma fonte primária, estudo ou reportagem (não só opinião)." },
    { chave: "recente", ok: recente, texto: "Pelo menos uma fonte publicada nos últimos 12 meses." },
    { chave: "demanda", ok: demanda, texto: "Um sinal de demanda registrado com data (por exemplo, o Estudo de conteúdo ou perguntas reais do público)." },
    { chave: "angulo", ok: proprio, texto: "Ângulo próprio descrito em 8 palavras ou mais e diferente dos títulos das fontes." },
  ];
  const n = criterios.filter((c) => c.ok).length;
  return { veredito: n === criterios.length ? "validada" : n >= 3 && criterios[0].ok ? "parcial" : "fraca", criterios };
}

/** Transforma os vídeos de maior desempenho do Estudo (API oficial do YouTube) em fontes de demanda, com a data do estudo. */
export function fontesDeEstudo(estudo: { nome: string; criadoEm: string; origem: "youtube" | "importado"; titulosTop: { titulo: string; canal?: string; views: number }[] }, novoId: () => string): Fonte[] {
  if (estudo.origem !== "youtube" || !dataValida(estudo.criadoEm)) return [];
  return [
    {
      id: novoId(),
      titulo: `Estudo de conteúdo: ${estudo.nome}`.slice(0, 160),
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(estudo.nome.slice(0, 80))}`,
      data: estudo.criadoEm,
      consultadaEm: estudo.criadoEm,
      tipo: "demanda",
      idioma: "",
      resumo: `Amostra coletada pela API oficial do YouTube; mais vistos: ${estudo.titulosTop.slice(0, 3).map((t) => `"${umaLinha(t.titulo, 60)}" (${t.views} views)`).join("; ")}.`.slice(0, 400),
    },
  ];
}

export const idiomaOuVazio = (x: unknown): Idioma | "" => ((IDIOMAS as readonly unknown[]).includes(x) ? (x as Idioma) : "");
