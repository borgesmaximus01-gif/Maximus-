import { z } from "../zod";
import { ETAPAS } from "./vendas";
import { PLATAFORMAS, TONS } from "./roteiro";
import { ProducaoSchema, producaoVazia } from "../producao/estado";

/**
 * O que você está construindo na Fábrica. Fica só neste navegador, numa chave própria (não entra no estado principal,
 * que tem teto de tamanho menor). Cada campo cai para o valor padrão se vier estragado; o conjunto tem teto de tamanho.
 */
export const CHAVE_FABRICA = "maximus.fabrica.v1";
export const FABRICA_MAX = 900_000;

const t = (max: number, padrao = "") => z.string().max(max).catch(padrao);
const n = (min: number, max: number, padrao: number) => z.number().finite().min(min).max(max).catch(padrao);
const PLAT = Object.keys(PLATAFORMAS) as [keyof typeof PLATAFORMAS, ...(keyof typeof PLATAFORMAS)[]];

const Capitulo = z.object({ titulo: t(160), resumo: t(400), texto: t(30_000) });
const Aula = z.object({ titulo: t(160), formato: z.enum(["vídeo", "leitura", "prática"]).catch("vídeo"), minutos: n(1, 240, 10), objetivo: t(300), roteiro: t(6000).optional() });
const Modulo = z.object({ titulo: t(200), objetivo: t(300), aulas: z.array(Aula).max(8).catch([]), entrega: t(300), revisao: z.array(z.string().max(300)).max(6).catch([]) });
const EstudoS = z.object({
  nome: t(80),
  origem: z.enum(["youtube", "importado"]).catch("importado"),
  criadoEm: t(10),
  n: n(0, 300, 0),
  licoes: z.array(z.string().max(500)).max(16).catch([]),
  ganhadores: z.array(z.string().max(20)).max(12).catch([]),
  titulosTop: z.array(z.object({ titulo: t(160), canal: t(80).optional(), views: n(0, 1e12, 0) })).max(10).catch([]),
  palavras: z.array(z.string().max(40)).max(12).catch([]),
  tags: z.array(z.string().max(40)).max(12).catch([]),
  duracaoTop: n(0, 172_800, 0).optional(),
});
const Lead = z.object({
  id: t(40),
  nome: t(80),
  contato: t(120),
  etapa: z.enum(ETAPAS).catch("novo"),
  valor: n(0, 10_000_000, 0),
  proximo: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).catch(""),
  nota: t(400),
});

export const ProjetoSchema = z
  .object({
    ideias: z.object({ tema: t(120), publico: t(120), rodada: n(0, 9999, 0) }).catch({ tema: "", publico: "", rodada: 0 }),
    roteiro: z
      .object({ tema: t(120), publico: t(120), plataforma: z.enum(PLAT).catch("reels"), duracao: n(15, 900, 60), tom: z.enum(TONS).catch("direto"), cta: t(160), pontos: t(1_500), texto: t(8_000) })
      .catch({ tema: "", publico: "", plataforma: "reels", duracao: 60, tom: "direto", cta: "", pontos: "", texto: "" }),
    ebook: z
      .object({ titulo: t(160), subtitulo: t(200), autor: t(80), tema: t(120), publico: t(120), promessa: t(200), numero: n(3, 20, 8), capitulos: z.array(Capitulo).max(20).catch([]) })
      .catch({ titulo: "", subtitulo: "", autor: "", tema: "", publico: "", promessa: "", numero: 8, capitulos: [] }),
    curso: z
      .object({ nome: t(160), tema: t(120), publico: t(120), resultado: t(200), autor: t(80), preco: n(0, 100_000, 0), garantiaDias: n(7, 90, 7), numeroModulos: n(2, 10, 5), aulasPorModulo: n(2, 8, 4), modulos: z.array(Modulo).max(10).catch([]), pagina: t(14_000), feitos: z.array(z.number().int().min(0).max(30)).max(30).catch([]) })
      .catch({ nome: "", tema: "", publico: "", resultado: "", autor: "", preco: 0, garantiaDias: 7, numeroModulos: 5, aulasPorModulo: 4, modulos: [], pagina: "", feitos: [] }),
    marketing: z
      .object({ produto: t(120), publico: t(120), dor: t(240), beneficio: t(240), oferta: t(240), cta: t(120), marca: t(80), rodada: n(0, 9999, 0), texto: t(8_000) })
      .catch({ produto: "", publico: "", dor: "", beneficio: "", oferta: "", cta: "", marca: "", rodada: 0, texto: "" }),
    canais: z.object({ tipo: z.enum(["dark", "historia"]).catch("historia"), tema: t(120), minutos: n(1, 20, 8), rodada: n(0, 9999, 0) }).catch({ tipo: "historia", tema: "", minutos: 8, rodada: 0 }),
    estudos: z.object({ lista: z.array(EstudoS).max(6).catch([]), usar: z.boolean().catch(true) }).catch({ lista: [], usar: true }),
    producao: ProducaoSchema.catch(producaoVazia()),
    vendas: z
      .object({
        produto: t(120),
        contato: t(80),
        meta: n(0, 100_000_000, 5000),
        preco: n(0, 1_000_000, 97),
        taxa: n(0, 100, 10),
        custoPorVenda: n(0, 1_000_000, 0),
        conversaoPagina: n(0, 100, 20),
        conversaoVenda: n(0, 100, 3),
        cpc: n(0, 1000, 0.8),
        valorItens: z.array(z.object({ nome: t(100), valor: n(0, 1_000_000, 0) })).max(12).catch([]),
        leads: z.array(Lead).max(200).catch([]),
      })
      .catch({ produto: "", contato: "", meta: 5000, preco: 97, taxa: 10, custoPorVenda: 0, conversaoPagina: 20, conversaoVenda: 3, cpc: 0.8, valorItens: [], leads: [] }),
  });

export type Projeto = z.infer<typeof ProjetoSchema>;

/** Projeto novo, com os valores padrão de cada seção. */
export const projetoVazio = (): Projeto => ProjetoSchema.parse({});

/** Valida qualquer coisa (JSON lido do disco ou de um arquivo) e devolve um projeto bem formado. */
export function lerProjeto(bruto: unknown): Projeto {
  const o = ProjetoSchema.safeParse(bruto && typeof bruto === "object" ? bruto : {});
  return o.success ? o.data : projetoVazio();
}

export function carregarProjeto(): Projeto {
  try {
    const raw = localStorage.getItem(CHAVE_FABRICA);
    if (!raw || raw.length > FABRICA_MAX) return projetoVazio();
    return lerProjeto(JSON.parse(raw));
  } catch {
    return projetoVazio();
  }
}

export type ResultadoSalvar = "ok" | "grande" | "erro";

export function salvarProjeto(p: Projeto): ResultadoSalvar {
  try {
    const raw = JSON.stringify(p);
    if (raw.length > FABRICA_MAX) return "grande";
    localStorage.setItem(CHAVE_FABRICA, raw);
    return "ok";
  } catch {
    return "erro";
  }
}

export const apagarProjeto = () => {
  try {
    localStorage.removeItem(CHAVE_FABRICA);
  } catch {
    /* sem armazenamento */
  }
};

/** Arquivo de projeto para guardar fora do navegador. */
export const projetoParaArquivo = (p: Projeto) => JSON.stringify({ app: "maximus-fabrica", versao: 1, projeto: p }, null, 1);

export function projetoDoArquivo(texto: string): Projeto | null {
  if (texto.length > FABRICA_MAX) return null;
  try {
    const j = JSON.parse(texto) as { app?: unknown; versao?: unknown; projeto?: unknown };
    return j && j.app === "maximus-fabrica" && j.versao === 1 ? lerProjeto(j.projeto) : null;
  } catch {
    return null;
  }
}
