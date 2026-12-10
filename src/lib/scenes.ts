import type { ModeId } from "./security";

/** Cenas extras (ferramentas) além dos 10 modos. Cada uma tem seu próprio modelo 3D e cor. */
export const TOOL_IDS = ["lab", "pesquisa", "biblioteca"] as const;
export type ToolId = (typeof TOOL_IDS)[number];
export type SceneId = ModeId | ToolId;

export const TOOLS: Record<ToolId, { nome: string; funcao: string; status: string; cor: string }> = {
  lab: {
    nome: "Laboratório",
    funcao: "Instrumentos para medir, simular e decidir: energia, força, sono, dinheiro, revisão e respiração.",
    status: "Instrumentos calibrados",
    cor: "#b48cff",
  },
  pesquisa: {
    nome: "Pesquisa",
    funcao: "Busque no que você já tem e peça dossiês estruturados, com nível de evidência e limites.",
    status: "Rede de fontes mapeada",
    cor: "#4fe3c1",
  },
  biblioteca: {
    nome: "Biblioteca",
    funcao: "Livros, diretrizes e estudos que sustentam os conselhos, com resumo e como aplicar.",
    status: "Acervo indexado",
    cor: "#ffd166",
  },
};

export const isTool = (s: string): s is ToolId => (TOOL_IDS as readonly string[]).includes(s);
