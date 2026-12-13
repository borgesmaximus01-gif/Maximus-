import type { ModeId } from "./security";

/** Cenas extras (ferramentas) além dos modos. Cada uma tem seu próprio modelo 3D e cor. */
export const TOOL_IDS = ["hoje", "imperio", "conexoes", "aula", "estudio", "midia", "camera", "cerebro", "lab", "pesquisa", "biblioteca", "cripto", "nucleo", "fabrica", "agente"] as const;
export type ToolId = (typeof TOOL_IDS)[number];
export type SceneId = ModeId | ToolId;

export const TOOLS: Record<ToolId, { nome: string; funcao: string; status: string; cor: string }> = {
  hoje: {
    nome: "Hoje",
    funcao: "Agenda, tarefas, missões e metas num só lugar. Escreva em português e o MAXIMUS organiza.",
    status: "Cronograma sincronizado",
    cor: "#e6bb5a",
  },
  imperio: {
    nome: "Império",
    funcao: "A sede dos seus agentes: cada andar é uma área, cada mesa um especialista. Veja quem está trabalhando, no quê, e leia os relatórios.",
    status: "Sede operando",
    cor: "#e6bb5a",
  },
  conexoes: {
    nome: "Conexões",
    funcao: "Spotify, YouTube, o seu PC e o cofre que sincroniza o MAXIMUS entre computador e celular. Você conecta, ele usa.",
    status: "Pontes prontas",
    cor: "#d9b064",
  },
  camera: {
    nome: "Câmera",
    funcao: "Mostre a mão para a câmera: aponte para mover o cursor, junte polegar e indicador para clicar ou desenhar no ar. Nada sai do seu computador.",
    status: "Visão pronta",
    cor: "#d9cfb8",
  },
  aula: {
    nome: "Sala de aula",
    funcao: "Aulas ao vivo, passo a passo: o professor explica, o quadro mostra e você responde.",
    status: "Aula pronta para começar",
    cor: "#c9a86a",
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
    cor: "#b08d57",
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
    cor: "#c2bcae",
  },
  agente: {
    nome: "Agente",
    funcao: "O Max usa ferramentas reais (cálculo, web, repositórios, npm, análise de código, conversão de arquivos) antes de responder.",
    status: "Ferramentas prontas",
    cor: "#d9b25f",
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
  cripto: {
    nome: "Criptografia",
    funcao: "A matemática que protege o Bitcoin e, aqui, o seu cofre: hash, mineração e a frase de recuperação. Mexa e veja funcionar.",
    status: "Laboratório de cifras",
    cor: "#d9b064",
  },
  nucleo: {
    nome: "Núcleo",
    funcao: "Decisões com revisão, reflexões, o Contestador, o autodiagnóstico e o backup: o que mantém o Max consistente com você ao longo do tempo.",
    status: "Dados só neste aparelho",
    cor: "#d9b064",
  },
  fabrica: {
    nome: "Fábrica",
    funcao: "Vídeo, e-book, curso, campanha e funil de vendas, da ideia ao produto à venda, com os seus modelos de IA escrevendo junto.",
    status: "Linha de produção ativa",
    cor: "#e6bb5a",
  },
};

export const isTool = (s: string): s is ToolId => (TOOL_IDS as readonly string[]).includes(s);
