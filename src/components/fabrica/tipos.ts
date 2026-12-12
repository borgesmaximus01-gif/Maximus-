import type { Projeto } from "@/lib/fabrica/projeto";

export const SECOES = ["ideias", "estudos", "canais", "video", "producao", "ebook", "curso", "marketing", "vendas"] as const;
export type Secao = (typeof SECOES)[number];
export const NOME_SECAO: Record<Secao, string> = { ideias: "Ideias", estudos: "Estudo", canais: "Canais", video: "Vídeo", producao: "Produção 3 idiomas", ebook: "E-book", curso: "Curso", marketing: "Marketing", vendas: "Vendas" };

/** Chaves do projeto salvo que cada seção edita. */
export type ChaveProjeto = keyof Projeto;

export type SecaoProps<K extends ChaveProjeto> = {
  d: Projeto[K];
  set: (p: Partial<Projeto[K]>) => void;
  irPara: (s: Secao) => void;
  aviso: (m: string) => void;
  /** dados de outras seções, só para leitura (por exemplo, o produto da Vendas vem do Curso) */
  projeto: Projeto;
  mudar: <C extends ChaveProjeto>(c: C, p: Partial<Projeto[C]>) => void;
};
