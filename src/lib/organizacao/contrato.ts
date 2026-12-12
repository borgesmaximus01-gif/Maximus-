import { AGENTS } from "../agents";
import { AUXILIARES, AUXILIAR, ehAuxiliar } from "../auxiliares";
import { perfilDe } from "../agente/especialistas";
import { Config } from "../ciclo/tipos";

/**
 * Contrato operacional de cada integrante dos 53 (Max + 26 nomeados + 26 auxiliares).
 * Tudo aqui é derivado de fontes que já existem (agents.ts, auxiliares.ts, especialistas.ts, ciclo/tipos.ts) mais uma tabela de cargos
 * e competências escrita à mão. O contrato descreve o que o agente PODE fazer; o que ele FEZ vem das ordens (ver fila.ts).
 */
export type Contrato = {
  id: string;
  nome: string;
  cargo: string;
  departamento: string;
  /** a quem responde (null só para o Max, que responde ao dono) */
  superior: string | null;
  missao: string;
  competencias: string[];
  ferramentas: string[];
  /** ids para os quais este agente pode delegar sozinho */
  delegaPara: string[];
  /** quem revisa o trabalho dele quando a ordem é crítica */
  revisor: string | null;
  /** pode reprovar a entrega de outros */
  podeReprovar: boolean;
  /** limite diário de chamadas de modelo (o mesmo do ciclo autônomo) */
  chamadasPorDia: number;
  criterios: string[];
};

type Linha = { cargo: string; competencias: string[] };

const CARGOS: Record<string, Linha> = {
  max: { cargo: "Inteligência central e diretor-geral", competencias: ["compreensão de intenção", "planejamento", "roteamento e delegação", "síntese e autocrítica"] },
  invictus: { cargo: "Diretor de estratégia", competencias: ["decisão sob incerteza", "cenários e consequências", "priorização"] },
  prime: { cargo: "Diretor de operações", competencias: ["planos de execução", "gestão de backlog", "prazos e dependências"] },
  honor: { cargo: "Auditor independente", competencias: ["revisão crítica", "verificação de critérios de aceitação", "detecção de lacunas e riscos"] },
  sentinela: { cargo: "Chefe de segurança e privacidade", competencias: ["modelagem de ameaças", "revisão de permissões", "proteção de dados"] },
  logos: { cargo: "Bibliotecário-chefe (Biblioteca Império)", competencias: ["organização do conhecimento", "resumo e indexação", "comparação de fontes"] },
  yasaf: { cargo: "Pesquisador acadêmico", competencias: ["estado da arte", "métodos e evidências", "distinção entre consenso e hipótese"] },
  knight: { cargo: "Verificador de informações", competencias: ["checagem de fatos", "avaliação de fontes", "calibração de confiança"] },
  sirius: { cargo: "Analista de inovação", competencias: ["tendências tecnológicas", "avaliação crítica de novidades"] },
  maestro: { cargo: "Engenheiro de software sênior", competencias: ["código e testes", "revisão e refatoração", "análise de impacto"] },
  vulcanus: { cargo: "Engenheiro de agentes", competencias: ["desenho de prompts e fluxos", "avaliação de agentes", "métricas de qualidade"] },
  tita: { cargo: "Engenheiro de infraestrutura", competencias: ["arquitetura de nuvem", "custo e cotas", "confiabilidade"] },
  aurelio: { cargo: "Diretor educacional", competencias: ["currículo e trilhas", "metas e revisão espaçada"] },
  constantino: { cargo: "Professor", competencias: ["explicação progressiva", "exemplos e analogias", "exercícios"] },
  legacy: { cargo: "Documentação e anotações", competencias: ["resumos", "flashcards", "consolidação de conteúdo"] },
  virtus: { cargo: "Assistente pessoal", competencias: ["organização do dia a dia", "decisões práticas"] },
  concordia: { cargo: "Agenda e rotina", competencias: ["cronogramas", "priorização de tarefas", "pausas realistas"] },
  elo: { cargo: "Comunicação", competencias: ["redação de mensagens", "tom por interlocutor", "revisão de texto"] },
  rocky: { cargo: "Treinador físico", competencias: ["progressão de treino", "segurança no exercício"] },
  magno: { cargo: "Diretor empresarial (Imperium)", competencias: ["modelo de negócio", "finanças básicas", "fato x hipótese x estimativa"] },
  apogeu: { cargo: "Diretor de estratégia comercial", competencias: ["posicionamento", "preço", "canais"] },
  royal: { cargo: "Diretor de marketing", competencias: ["calendário de conteúdo", "roteiros", "copy honesta"] },
  courage: { cargo: "Diretor de vendas", competencias: ["funil", "scripts éticos", "objeções"] },
  spartacus: { cargo: "Diretor de prospecção", competencias: ["perfil de cliente ideal", "canais legítimos", "abordagem respeitosa"] },
  colosso: { cargo: "Diretor de produtos digitais", competencias: ["e-books e cursos", "templates", "lançamento"] },
  brasao: { cargo: "Diretor de design", competencias: ["identidade visual", "layout e tipografia", "modelagem 2D/3D"] },
  solis: { cargo: "Diretor de multimídia", competencias: ["roteiros", "direção de vídeo e áudio", "prompts de imagem"] },
};

/** Quem revisa quem. Auxiliar → superior; Honor → Sentinela; os demais → Honor. */
export function revisorDe(id: string): string | null {
  if (ehAuxiliar(id)) return AUXILIAR[id].superior;
  if (id === "honor") return "sentinela";
  return "honor";
}

/** Escopo de delegação: o Max chega a todos os nomeados; diretores de área, aos colegas de área e aos próprios auxiliares; auditores e auxiliares não delegam. */
const DIRETORES_DE_AREA = new Set(["invictus", "prime", "magno", "aurelio", "vulcanus", "maestro", "logos"]);
export function delegaPara(id: string): string[] {
  if (id === "max") return Object.keys(AGENTS).filter((x) => x !== "max");
  if (ehAuxiliar(id) || id === "honor" || id === "sentinela") return [];
  const meus = AUXILIARES.filter((a) => a.superior === id).map((a) => a.id);
  if (DIRETORES_DE_AREA.has(id)) {
    const area = AGENTS[id].area;
    return [...Object.keys(AGENTS).filter((x) => x !== id && AGENTS[x].area === area), ...meus];
  }
  return meus;
}

const CRITERIOS_AREA: Record<string, string[]> = {
  "Coordenação executiva": ["decisão com riscos explícitos", "critérios de pronto verificáveis"],
  "Pesquisa e conhecimento": ["fonte citada ou lacuna declarada", "nenhuma referência inventada"],
  Engenharia: ["código executável com teste", "riscos e casos-limite listados"],
  "Educação": ["conceito correto no nível pedido", "exemplo resolvido"],
  "Assistência pessoal": ["ação concreta com prazo", "não assume compromisso externo"],
  Imperium: ["premissas à vista", "nenhum número de mercado inventado"],
  "Design e multimídia": ["justificativa de design", "respeito à identidade da marca"],
  "Núcleo": ["responde a pergunta feita", "incerteza declarada"],
};

export function contratoDe(id: string): Contrato | null {
  const chamadasPorDia = Config.parse({}).chamadasPorAgenteDia;
  if (ehAuxiliar(id)) {
    const a = AUXILIAR[id];
    return {
      id,
      nome: a.nome,
      cargo: `Auxiliar de ${AGENTS[a.superior].name}`,
      departamento: a.area,
      superior: a.superior,
      missao: a.missao,
      competencias: [a.foco],
      ferramentas: perfilDe(id).ferramentas,
      delegaPara: [],
      revisor: a.superior,
      podeReprovar: false,
      chamadasPorDia,
      criterios: ["entrega é rascunho para o superior", ...(CRITERIOS_AREA[a.area] ?? [])],
    };
  }
  const ag = AGENTS[id];
  const c = CARGOS[id];
  if (!ag || !c) return null;
  return {
    id,
    nome: ag.name,
    cargo: c.cargo,
    departamento: ag.area,
    superior: id === "max" ? null : id === "honor" || id === "sentinela" ? "max" : AREA_DIRETOR[ag.area] && AREA_DIRETOR[ag.area] !== id ? AREA_DIRETOR[ag.area] : "max",
    missao: ag.mission,
    competencias: c.competencias,
    ferramentas: perfilDe(id).ferramentas,
    delegaPara: delegaPara(id),
    revisor: revisorDe(id),
    podeReprovar: id === "honor" || id === "sentinela",
    chamadasPorDia,
    criterios: CRITERIOS_AREA[ag.area] ?? [],
  };
}

/** Diretor imediato de cada área (quem fica acima dos colegas). Áreas sem diretor respondem ao Max. */
const AREA_DIRETOR: Record<string, string> = { Imperium: "magno", "Educação": "aurelio", Engenharia: "maestro", "Pesquisa e conhecimento": "logos" };

export const TODOS_OS_CONTRATOS: Contrato[] = [...Object.keys(AGENTS), ...AUXILIARES.map((a) => a.id)].map((id) => contratoDe(id)!);
