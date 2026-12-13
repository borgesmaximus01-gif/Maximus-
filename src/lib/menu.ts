import type { ModeId } from "./security";
import type { ToolId } from "./scenes";

/**
 * Menu único do MAXIMUS: poucos itens visíveis, cada um com várias coisas dentro.
 * Os quatro pilares guiam a conversa (modos); os grupos de baixo abrem ferramentas.
 */
export type Destino = { tipo: "modo"; id: ModeId; nome: string } | { tipo: "aba"; id: ToolId; nome: string };
export type Grupo = { id: string; numeral?: string; nome: string; lema: string; itens: Destino[] };

const modo = (id: ModeId, nome: string): Destino => ({ tipo: "modo", id, nome });
const aba = (id: ToolId, nome: string): Destino => ({ tipo: "aba", id, nome });

export const PILARES_MENU: Grupo[] = [
  { id: "mente", numeral: "I", nome: "Mente", lema: "Foco, ansiedade e decisões", itens: [modo("mente", "Mente")] },
  { id: "espirito", numeral: "II", nome: "Espiritualidade", lema: "Oração, virtude e sentido", itens: [modo("espiritualidade", "Espiritualidade")] },
  { id: "saude", numeral: "III", nome: "Saúde", lema: "Treino, nutrição e sono", itens: [modo("treino", "Treino"), modo("nutricao", "Nutrição"), modo("sono", "Sono")] },
  { id: "prosperidade", numeral: "IV", nome: "Prosperidade", lema: "Finanças e carreira", itens: [modo("financas", "Finanças"), modo("carreira", "Carreira")] },
];

export const GRUPOS_MENU: Grupo[] = [
  { id: "rotina", nome: "Rotina", lema: "Hoje, hábitos e planejamento", itens: [aba("hoje", "Hoje"), modo("habitos", "Hábitos"), modo("planejador", "Planejamento")] },
  { id: "aprendizado", nome: "Aprendizado", lema: "Aula, estudos, biblioteca, pesquisa e criptografia", itens: [aba("aula", "Aula"), modo("estudos", "Estudos"), aba("biblioteca", "Biblioteca"), aba("pesquisa", "Pesquisa"), aba("cripto", "Criptografia")] },
  { id: "imperio", nome: "Império", lema: "Agentes, fábrica de produtos, notícias e conexões", itens: [aba("imperio", "Sede e agentes"), aba("fabrica", "Fábrica"), aba("conexoes", "Conexões")] },
  { id: "oficina", nome: "Oficina", lema: "Agente, estúdio, mídia, câmera, lab e cérebro", itens: [aba("agente", "Agente"), aba("estudio", "Estúdio 3D"), aba("midia", "Mídia"), aba("camera", "Câmera"), aba("lab", "Laboratório"), aba("nucleo", "Núcleo"), aba("cerebro", "Cérebro")] },
];

export const MENU: Grupo[] = [...PILARES_MENU, ...GRUPOS_MENU];

/** Em que grupo está o destino atual (a aba aberta tem prioridade sobre o modo). */
export function grupoAtual(mode: ModeId, aba: string): string | null {
  const porAba = MENU.find((g) => g.itens.some((d) => d.tipo === "aba" && d.id === aba));
  if (porAba) return porAba.id;
  return MENU.find((g) => g.itens.some((d) => d.tipo === "modo" && d.id === mode))?.id ?? null;
}

/** Nome curto de uma ferramenta no menu, para o cabeçalho do console. */
export function nomeDaAba(id: string): string | undefined {
  for (const g of MENU) for (const d of g.itens) if (d.tipo === "aba" && d.id === id) return d.nome;
  return undefined;
}
