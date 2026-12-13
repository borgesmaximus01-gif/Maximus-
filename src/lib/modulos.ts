import type { ModeId } from "./security";
import type { ToolId } from "./scenes";
import type { Secao } from "@/components/fabrica/tipos";
import { MENU } from "./menu";

/**
 * Arquitetura de informação do MAXIMUS: oito módulos, cada um com destinos reais.
 * Todo destino aponta para um modo de conversa ou ferramenta que já existe; nada aqui é decorativo.
 * O teste tests/modulos.test.ts garante que nenhum destino do menu antigo ficou órfão.
 */
export type Alvo =
  | { tipo: "modo"; id: ModeId }
  | { tipo: "aba"; id: ToolId | "perfil"; secao?: Secao; foco?: string };

export type Item = { id: string; nome: string; dica: string; alvo: Alvo; palavras?: string };
export type ModuloId = "max" | "conselho" | "imperio" | "imperium" | "vibe" | "labs" | "ideias" | "assistente";
export type Modulo = { id: ModuloId; nome: string; lema: string; tecla: string; itens: Item[] };

const modo = (id: ModeId, nome: string, dica: string, palavras = ""): Item => ({ id: `modo-${id}`, nome, dica, alvo: { tipo: "modo", id }, palavras });
const aba = (id: ToolId | "perfil", nome: string, dica: string, palavras = "", extra: { secao?: Secao; foco?: string } = {}): Item => ({
  id: `aba-${id}${extra.secao ? `-${extra.secao}` : ""}${extra.foco ? `-${extra.foco}` : ""}`,
  nome,
  dica,
  alvo: { tipo: "aba", id, ...extra },
  palavras,
});

export const MODULOS: Modulo[] = [
  {
    id: "max",
    nome: "Max",
    lema: "A inteligência central e os seus pilares",
    tecla: "m",
    itens: [
      modo("jarvis", "Central", "Conversa geral com o Max", "inicio home chat conversa"),
      modo("mente", "Mente", "Foco, ansiedade e decisões", "ansiedade foco psicologia"),
      modo("espiritualidade", "Espiritualidade", "Oração, virtude e sentido", "oracao fe virtude"),
      modo("treino", "Treino", "Plano de treino e progressão", "academia musculacao exercicio"),
      modo("nutricao", "Nutrição", "Metas de calorias e macros", "dieta alimentacao comida"),
      modo("sono", "Sono", "Rotina e higiene do sono", "dormir descanso"),
      modo("financas", "Finanças", "Orçamento e dívidas, sem promessas", "dinheiro investimento orcamento"),
      modo("carreira", "Carreira", "Plano profissional de 12 meses", "trabalho emprego"),
    ],
  },
  {
    id: "conselho",
    nome: "Conselho",
    lema: "Vários modelos de IA, um veredito",
    tecla: "c",
    itens: [
      aba("conexoes", "Conselho de IAs", "Modelos, chaves e votação entre IAs", "modelos llm votacao chaves gemini groq openrouter nvidia", { foco: "conselho-ia" }),
      aba("conexoes", "Conexões e cofre", "Spotify, YouTube, seu PC e cofre entre aparelhos", "spotify youtube cofre backup pc"),
    ],
  },
  {
    id: "imperio",
    nome: "Império",
    lema: "Biblioteca, agentes e estudo",
    tecla: "i",
    itens: [
      aba("biblioteca", "Biblioteca Império", "Livros, documentos e anotações", "livros pdf leitura acervo"),
      aba("imperio", "Sede e agentes", "Quem trabalha em quê, e os relatórios", "agentes equipe escritorio"),
      aba("pesquisa", "Pesquisa", "Busca nas conversas, metas e biblioteca", "buscar procurar"),
      aba("aula", "Sala de aula", "Aulas ao vivo, passo a passo", "professor curso ensino"),
      modo("estudos", "Estudos", "Recuperação ativa e revisão espaçada", "estudar prova revisao"),
      aba("cripto", "Criptografia", "Cifrar e decifrar textos e arquivos", "cifra senha seguranca"),
    ],
  },
  {
    id: "imperium",
    nome: "Imperium",
    lema: "Negócios: da ideia à venda",
    tecla: "u",
    itens: [
      aba("fabrica", "Canais", "Estrutura de canais de conteúdo", "youtube nicho canal", { secao: "canais" }),
      aba("fabrica", "Vídeo", "Roteiro e vídeo", "roteiro video", { secao: "video" }),
      aba("fabrica", "Produção em 3 idiomas", "Versões em português, inglês e espanhol", "traducao idiomas", { secao: "producao" }),
      aba("fabrica", "E-book", "Capítulos, capa e exportação", "livro digital", { secao: "ebook" }),
      aba("fabrica", "Curso", "Módulos e aulas de um curso", "curso online", { secao: "curso" }),
      aba("fabrica", "Marketing", "Campanhas e calendário editorial", "campanha anuncio conteudo", { secao: "marketing" }),
      aba("fabrica", "Vendas", "Oferta, funil e números", "funil oferta receita", { secao: "vendas" }),
      aba("midia", "Mídia", "Editor de vídeo e áudio no navegador", "editar video audio legenda"),
    ],
  },
  {
    id: "vibe",
    nome: "Vibe Coder",
    lema: "Agente que lê código e usa ferramentas",
    tecla: "v",
    itens: [aba("agente", "Agente de código e pesquisa", "Envie arquivos, veja o impacto de mudanças e cada passo do agente", "codigo programar impacto repositorio skills ferramentas diario")],
  },
  {
    id: "labs",
    nome: "Laboratórios",
    lema: "Instrumentos, 3D e redes neurais",
    tecla: "l",
    itens: [
      aba("lab", "Laboratório", "Energia, força, sono, dinheiro e respiração", "simulacao instrumentos atlas"),
      aba("estudio", "Estúdio 3D", "Modele cenas escrevendo e exporte OBJ ou GLB", "modelagem glb obj"),
      aba("camera", "Câmera e mãos", "Controle por gestos, tudo no seu aparelho", "gestos visao"),
      aba("nucleo", "Núcleo", "Decisões, reflexões, Contestador, autodiagnóstico e backup", "decisao reflexao diario contestar diagnostico backup continuidade"),
      aba("cerebro", "Cérebro", "Redes neurais treinadas aqui", "neural memoria treino"),
    ],
  },
  {
    id: "ideias",
    nome: "Mundo das Ideias",
    lema: "Pensar antes de produzir",
    tecla: "d",
    itens: [
      aba("fabrica", "Ideias", "Banco de ideias e priorização", "brainstorm", { secao: "ideias" }),
      aba("fabrica", "Estudo de mercado", "Referências e análise para embasar ideias", "pesquisa mercado referencias", { secao: "estudos" }),
    ],
  },
  {
    id: "assistente",
    nome: "Assistente Pessoal",
    lema: "Agenda, hábitos e rotina",
    tecla: "a",
    itens: [
      aba("hoje", "Hoje", "Agenda, tarefas, missões e metas", "agenda tarefas calendario lembrete"),
      modo("habitos", "Hábitos", "Rotina diária sustentável", "rotina"),
      modo("planejador", "Planejamento", "Do objetivo ao primeiro passo", "metas objetivos plano"),
      aba("perfil", "Perfil e backup", "Seus dados, backup e apagar tudo", "configuracoes dados exportar"),
    ],
  },
];

export const alvoId = (a: Alvo): string =>
  a.tipo === "modo" ? `modo:${a.id}` : `aba:${a.id}${a.secao ? `:${a.secao}` : ""}${a.foco ? `#${a.foco}` : ""}`;

export const TODOS_ITENS = MODULOS.flatMap((m) => m.itens.map((i) => ({ modulo: m, item: i })));

export function acharItem(id: string) {
  return TODOS_ITENS.find((x) => x.item.id === id);
}

/** Módulo que contém o destino atual (aba aberta tem prioridade; Fábrica distingue pela seção). */
export function moduloAtual(modo: ModeId, abaAtiva: string, secao?: Secao): ModuloId {
  if (abaAtiva === "chat") return MODULOS.find((m) => m.itens.some((i) => i.alvo.tipo === "modo" && i.alvo.id === modo))?.id ?? "max";
  const candidatos = TODOS_ITENS.filter((x) => x.item.alvo.tipo === "aba" && x.item.alvo.id === abaAtiva);
  if (abaAtiva === "fabrica") return (candidatos.find((x) => x.item.alvo.tipo === "aba" && x.item.alvo.secao === secao) ?? candidatos[0])?.modulo.id ?? "imperium";
  return candidatos[0]?.modulo.id ?? "max";
}

/** Garante que o menu antigo não perdeu nenhum destino ao ser reagrupado. */
export function destinosOrfaos(): string[] {
  const novos = new Set(TODOS_ITENS.map((x) => (x.item.alvo.tipo === "modo" ? `modo:${x.item.alvo.id}` : `aba:${x.item.alvo.id}`)));
  const velhos = MENU.flatMap((g) => g.itens.map((d) => `${d.tipo}:${d.id}`));
  return velhos.filter((d) => !novos.has(d));
}

/** Id do item de menu que corresponde ao estado atual da tela (para marcar aria-current). */
export function itemAtivo(modoAtual: ModeId, abaAtiva: string, secao?: Secao, foco?: string): string | null {
  for (const { item } of TODOS_ITENS) {
    const a = item.alvo;
    if (abaAtiva === "chat") {
      if (a.tipo === "modo" && a.id === modoAtual) return item.id;
      continue;
    }
    if (a.tipo !== "aba" || a.id !== abaAtiva) continue;
    if (a.secao && a.secao !== secao) continue;
    if (abaAtiva === "conexoes" && (a.foco ?? undefined) !== (foco ?? undefined)) continue;
    return item.id;
  }
  return null;
}
