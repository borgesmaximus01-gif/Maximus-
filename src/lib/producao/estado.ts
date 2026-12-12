import { z } from "../zod";
import { PLATAFORMAS } from "../fabrica/roteiro";
import { IDIOMAS, type Idioma } from "./idiomas";
import { TIPOS_FONTE, dataValida, dominio } from "./pesquisa";

/**
 * O que a produção de vídeo guarda (dentro do projeto da Fábrica, só neste navegador) e as regras do registro de versões.
 * "Produzido" e "publicado" são coisas diferentes: o MAXIMUS nunca publica sozinho e não consegue conferir uma publicação;
 * ele só registra o que VOCÊ informa, com data, e diz isso na tela.
 */

const t = (max: number, padrao = "") => z.string().max(max).catch(padrao);
const n = (min: number, max: number, padrao: number) => z.number().finite().min(min).max(max).catch(padrao);
const PLAT = Object.keys(PLATAFORMAS) as [keyof typeof PLATAFORMAS, ...(keyof typeof PLATAFORMAS)[]];
const IDI = z.enum(IDIOMAS);

export const ESTADOS = ["rascunho", "revisado", "aprovado", "produzido", "publicado"] as const;
export type Estado = (typeof ESTADOS)[number];

export const REDES = ["youtube", "tiktok"] as const;
export type Rede = (typeof REDES)[number];

const FonteS = z.object({
  id: t(40),
  titulo: t(160),
  url: t(500),
  data: t(10),
  consultadaEm: t(10),
  tipo: z.enum(TIPOS_FONTE).catch("outra"),
  idioma: z.enum(["", ...IDIOMAS]).catch(""),
  resumo: t(400),
});
const IdeiaS = z.object({ id: t(40), titulo: t(160), angulo: t(300), fontes: z.array(z.string().max(40)).max(12).catch([]) });
const EventoS = z.object({ estado: z.enum(ESTADOS), em: t(25), ator: z.enum(["sistema", "dono"]).catch("sistema"), nota: t(300) });
const PublicacaoS = z.object({ rede: z.enum(REDES), url: t(300), data: t(10), informadoPeloDono: z.boolean() });
const VersaoS = z.object({
  id: t(40),
  ideiaId: t(40),
  idioma: IDI.catch("pt"),
  numero: n(1, 999, 1),
  criadoEm: t(25),
  texto: t(6000),
  plataforma: z.enum(PLAT).catch("reels"),
  duracao: n(15, 900, 60),
  /** duração medida da narração gravada (0 = ainda não medida) */
  duracaoAudio: n(0, 3600, 0),
  hash: t(64),
  estado: z.enum(ESTADOS).catch("rascunho"),
  titulo: t(100),
  descricao: t(2000),
  tags: t(300),
  arquivo: t(120),
  motorVoz: t(60),
  publicacao: PublicacaoS.nullable().catch(null),
  historico: z.array(EventoS).max(40).catch([]),
});
const ContaS = z.object({ rede: z.enum(REDES).catch("youtube"), nome: t(80), conferidoEm: t(10) });

export const ProducaoSchema = z.object({
  tema: t(120),
  publico: t(120),
  plataforma: z.enum(PLAT).catch("reels"),
  duracao: n(15, 900, 60),
  tom: z.enum(["direto", "acolhedor", "enérgico", "sério"]).catch("direto"),
  cta: t(160),
  pontos: z.partialRecord(IDI, z.string().max(1500)).catch({}),
  fontes: z.array(FonteS).max(40).catch([]),
  ideias: z.array(IdeiaS).max(20).catch([]),
  versoes: z.array(VersaoS).max(36).catch([]),
  /** nome do canal/conta de cada idioma, informado por você; vazio = ainda não existe ou não foi informado */
  contas: z.partialRecord(IDI, ContaS).catch({}),
});

export type Producao = z.infer<typeof ProducaoSchema>;
export type Versao = z.infer<typeof VersaoS>;
export type Evento = z.infer<typeof EventoS>;
export const producaoVazia = (): Producao => ProducaoSchema.parse({});

export const MAX_VERSOES_POR_IDIOMA = 12;

/** SHA-256 em hexadecimal, do texto normalizado (quebras de linha e espaços nas pontas não mudam o hash). */
export async function hashTexto(texto: string): Promise<string> {
  const norm = texto.replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean).join("\n");
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(norm));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const linhasDe = (texto: string) => texto.split("\n").map((l) => l.trim()).filter(Boolean);

export async function criarVersao(p: { id: string; ideiaId: string; idioma: Idioma; texto: string; plataforma: Versao["plataforma"]; duracao: number; existentes: readonly Versao[]; agora: string; titulo?: string }): Promise<Versao> {
  const numero = Math.max(0, ...p.existentes.filter((v) => v.idioma === p.idioma).map((v) => v.numero)) + 1;
  return {
    id: p.id,
    ideiaId: p.ideiaId,
    idioma: p.idioma,
    numero,
    criadoEm: p.agora,
    texto: p.texto.slice(0, 6000),
    plataforma: p.plataforma,
    duracao: p.duracao,
    duracaoAudio: 0,
    hash: await hashTexto(p.texto),
    estado: "rascunho",
    titulo: (p.titulo ?? "").slice(0, 100),
    descricao: "",
    tags: "",
    arquivo: "",
    motorVoz: "",
    publicacao: null,
    historico: [{ estado: "rascunho", em: p.agora, ator: "sistema", nota: `Versão ${numero} criada.` }],
  };
}

export type Resultado = { ok: true; versao: Versao } | { ok: false; erro: string };
const erro = (e: string): Resultado => ({ ok: false, erro: e });

const ANFITRIOES: Record<Rede, string[]> = { youtube: ["youtube.com", "m.youtube.com", "youtu.be"], tiktok: ["tiktok.com", "vm.tiktok.com", "m.tiktok.com"] };

export function urlDaRedeValida(rede: Rede, url: string): boolean {
  const d = dominio(url);
  return !!d && ANFITRIOES[rede].some((h) => d === h || d.endsWith("." + h));
}

export type PedidoAvanco =
  | { para: "revisado"; revisaoAprovavel: boolean; hashAtual: string }
  | { para: "aprovado"; confirmadoPeloDono: boolean }
  | { para: "produzido"; arquivo: string; motor: string; duracaoAudio?: number }
  | { para: "publicado"; rede: Rede; url: string; data: string; confirmadoPeloDono: boolean };

/** Faz a versão avançar um passo, só se as condições do passo foram cumpridas. Sempre para o estado seguinte; nunca pula. */
export function avancar(v: Versao, pedido: PedidoAvanco, agora: string, hoje: string): Resultado {
  const proximo = ESTADOS[ESTADOS.indexOf(v.estado) + 1];
  if (pedido.para !== proximo) return erro(`Esta versão está em "${v.estado}". O próximo passo é "${proximo ?? "nenhum"}".`);
  const ev = (ator: Evento["ator"], nota: string): Evento => ({ estado: pedido.para, em: agora, ator, nota });
  const com = (parte: Partial<Versao>, e: Evento): Resultado => ({ ok: true, versao: { ...v, ...parte, estado: pedido.para, historico: [...v.historico, e].slice(-40) } });
  switch (pedido.para) {
    case "revisado":
      if (!pedido.revisaoAprovavel) return erro("A revisão ainda tem bloqueios. Corrija o texto e revise de novo.");
      if (pedido.hashAtual !== v.hash) return erro("O texto mudou depois da última revisão. Crie uma nova versão ou refaça a revisão.");
      return com({}, ev("sistema", "Revisão automática sem bloqueios."));
    case "aprovado":
      if (!pedido.confirmadoPeloDono) return erro("A aprovação precisa da sua confirmação.");
      return com({}, ev("dono", "Aprovada por você para produção."));
    case "produzido": {
      const arquivo = pedido.arquivo.trim().slice(0, 120);
      if (!arquivo) return erro("Diga o nome do arquivo de áudio ou vídeo que foi produzido.");
      return com({ arquivo, motorVoz: pedido.motor.trim().slice(0, 60), duracaoAudio: pedido.duracaoAudio && pedido.duracaoAudio > 0 ? Math.min(3600, pedido.duracaoAudio) : v.duracaoAudio }, ev("dono", `Produzido: ${arquivo} (informado por você).`));
    }
    case "publicado": {
      if (!pedido.confirmadoPeloDono) return erro("Confirme que você mesmo publicou. O MAXIMUS não publica e não consegue conferir sozinho.");
      if (!urlDaRedeValida(pedido.rede, pedido.url)) return erro(`Cole o endereço real do vídeo publicado no ${pedido.rede === "youtube" ? "YouTube" : "TikTok"} (https://…).`);
      if (!dataValida(pedido.data) || pedido.data > hoje) return erro("Informe a data da publicação (aaaa-mm-dd), que não pode estar no futuro.");
      return com({ publicacao: { rede: pedido.rede, url: pedido.url.slice(0, 300), data: pedido.data, informadoPeloDono: true } }, ev("dono", `Publicado no ${pedido.rede} em ${pedido.data} (informado por você, não verificado).`));
    }
  }
}

export const NOME_ESTADO: Record<Estado, string> = { rascunho: "Rascunho", revisado: "Revisado", aprovado: "Aprovado", produzido: "Produzido", publicado: "Publicado" };
