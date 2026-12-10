import type { ModeId } from "./security";

/** Cenas extras (ferramentas) além dos 10 modos. Cada uma tem seu próprio modelo 3D e cor. */
export const TOOL_IDS = ["hoje", "aula", "estudio", "lab", "pesquisa", "biblioteca"] as const;
export type ToolId = (typeof TOOL_IDS)[number];
export type SceneId = ModeId | ToolId;

export const TOOLS: Record<ToolId, { nome: string; funcao: string; status: string; cor: string }> = {
  hoje: {
    nome: "Hoje",
    funcao: "Agenda, tarefas, missões e metas num só lugar. Escreva em português e o MAXIMUS organiza.",
    status: "Cronograma sincronizado",
    cor: "#f2b544",
  },
  aula: {
    nome: "Sala de aula",
    funcao: "Aulas ao vivo, passo a passo: o professor explica, o quadro mostra e você responde.",
    status: "Aula pronta para começar",
    cor: "#6ea8ff",
  },
  estudio: {
    nome: "Estúdio 3D",
    funcao: "Monte uma cena escrevendo: crie, pinte, mova e apague formas. Depois baixe em OBJ ou GLB.",
    status: "Mesa de modelagem pronta",
    cor: "#ff8a5c",
  },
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
