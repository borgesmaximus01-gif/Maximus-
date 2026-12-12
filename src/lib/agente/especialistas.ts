import { AGENTS, isAgent } from "../agents";
import { AUXILIAR, AUXILIARES, ehAuxiliar } from "../auxiliares";

/**
 * Cada especialista do Max tem o seu próprio laço de agente: missão (de agents.ts), ferramentas permitidas, método padrão e
 * diário próprio (memória isolada: o diário de um não aparece para o outro). Mais ferramentas não é melhor: um revisor
 * de segurança não precisa de busca na web, e um agente com menos ferramentas erra menos e é mais fácil de auditar.
 */
const LEITURA = ["calcular", "data_hora"];
const WEB = ["buscar_web", "ler_pagina"];
const CODIGO = ["analisar_codigo", "github_listar", "github_ler", "npm_pacote", "converter_markdown"];

export type Perfil = { ferramentas: string[]; skill?: string };

const AREA: Record<string, Perfil> = {
  "Núcleo": { ferramentas: [...LEITURA, ...WEB, ...CODIGO] },
  "Coordenação executiva": { ferramentas: [...LEITURA, ...WEB, "converter_markdown"], skill: "plano" },
  "Pesquisa e conhecimento": { ferramentas: [...LEITURA, ...WEB, "converter_markdown"], skill: "pesquisa" },
  Engenharia: { ferramentas: [...LEITURA, ...CODIGO, ...WEB], skill: "explorar" },
  "Educação": { ferramentas: [...LEITURA, ...WEB, "converter_markdown"] },
  "Assistência pessoal": { ferramentas: [...LEITURA, ...WEB] },
  Imperium: { ferramentas: [...LEITURA, ...WEB, "converter_markdown"], skill: "plano" },
  "Design e multimídia": { ferramentas: [...LEITURA, ...WEB, "converter_markdown"] },
};

/** Ajustes por agente sobre o padrão da área. */
const AJUSTE: Record<string, Partial<Perfil>> = {
  honor: { ferramentas: [...LEITURA, "ler_pagina", "converter_markdown", "analisar_codigo"], skill: "verificar" },
  sentinela: { ferramentas: [...LEITURA, "ler_pagina", "analisar_codigo", "npm_pacote"], skill: "revisar" },
  knight: { ferramentas: [...LEITURA, ...WEB], skill: "verificar" },
  maestro: { skill: "teste-primeiro" },
  tita: { skill: "plano" },
  constantino: { skill: undefined },
};

export function perfilDe(id: string): Perfil {
  if (ehAuxiliar(id)) return { ferramentas: AUXILIAR[id].ferramentas, skill: AUXILIAR[id].skill };
  const a = AGENTS[isAgent(id) ? id : "max"];
  const base = AREA[a.area] ?? AREA["Núcleo"];
  return { ...base, ...(AJUSTE[id] ?? {}) };
}

export const ESPECIALISTAS = Object.entries(AGENTS).map(([id, a]) => ({ id, nome: a.name, area: a.area }));
/** Os 26 auxiliares, agrupados no seletor sob o superior de cada um. */
export const AUXILIARES_LISTA = AUXILIARES.map((a) => ({ id: a.id, nome: a.nome, area: a.area, superior: AGENTS[a.superior].name }));

export function identidade(id: string): { id: string; nome: string; area: string; missao: string; superior?: string } {
  if (ehAuxiliar(id)) {
    const x = AUXILIAR[id];
    return { id: x.id, nome: x.nome, area: x.area, missao: x.missao, superior: AGENTS[x.superior].name };
  }
  const k = isAgent(id) ? id : "max";
  const a = AGENTS[k];
  return { id: k, nome: a.name, area: a.area, missao: a.mission };
}
