import type { ModeId } from "./security";

/** Cenas extras (ferramentas) além dos 10 modos. Cada uma tem seu próprio modelo 3D e cor. */
export const TOOL_IDS = ["hoje", "aula", "estudio", "midia", "cerebro", "lab", "pesquisa", "biblioteca"] as const;
export type ToolId = (typeof TOOL_IDS)[number];
export type SceneId = ModeId | ToolId;

export const TOOLS: Record<ToolId, { nome: string; funcao: string; status: string; cor: string }> = {
  hoje: {
    nome: "Hoje",
    funcao: "Agenda, tarefas, missões e metas num só lugar. Escreva em português e o MAXIMUS organiza.",
    status: "Cronograma sincronizado",
    cor: "#e6bb5a",
  },
  aula: {
    nome: "Sala de aula",
    funcao: "Aulas ao vivo, passo a passo: o professor explica, o quadro mostra e você responde.",
    status: "Aula pronta para começar",
    cor: "#4a74ff",
  },
  estudio: {
    nome: "Estúdio 3D",
    funcao: "Monte uma cena escrevendo: crie, pinte, mova e apague formas. Depois baixe em OBJ ou GLB.",
    status: "Mesa de modelagem pronta",
    cor: "#c9954a",
  },
  midia: {
    nome: "Mídia",
    funcao: "Edite vídeo e áudio no navegador e gere vídeos por IA. Corte, cor, velocidade, título e exportação.",
    status: "Ilha de edição pronta",
    cor: "#5b7dff",
  },
  cerebro: {
    nome: "Cérebro",
    funcao: "Redes neurais de verdade, treinadas aqui: elas leem, associam e lembram. Ensine o MAXIMUS com a web e seus documentos.",
    status: "Redes neurais em operação",
    cor: "#e6bb5a",
  },
  lab: {
    nome: "Laboratório",
    funcao: "Instrumentos para medir, simular e decidir: energia, força, sono, dinheiro, revisão e respiração.",
    status: "Instrumentos calibrados",
    cor: "#b7bfd6",
  },
  pesquisa: {
    nome: "Pesquisa",
    funcao: "Busque no que você já tem e peça dossiês estruturados, com nível de evidência e limites.",
    status: "Rede de fontes mapeada",
    cor: "#e9e4d6",
  },
  biblioteca: {
    nome: "Biblioteca",
    funcao: "Livros, diretrizes e estudos que sustentam os conselhos, com resumo e como aplicar.",
    status: "Acervo indexado",
    cor: "#f0cf72",
  },
};

export const isTool = (s: string): s is ToolId => (TOOL_IDS as readonly string[]).includes(s);
