import { AGENTS } from "./agents";
import { addTask, atrasadas, conflitos, dataBR, doDia, fmtMin, horarioLivre, proxima, semana, toMin } from "./agenda";
import { somaDias } from "./calc";
import { LIBRARY } from "./library";
import { streakOf, type State } from "./store";

/**
 * Motor de operação dos agentes. Roda no navegador, sem IA paga: cada agente faz verificações reais
 * sobre os seus dados (agenda, metas, roda da vida, cursos) e devolve relatórios, planos e propostas.
 * Nada é alterado aqui: propostas só viram mudança quando você aprova (ou, no modo "agir", quando são
 * pequenas e reversíveis, sempre com registro e botão de desfazer).
 */

export type Status = "trabalhando" | "relatando" | "aguardando";
export type Proposta = { kind: "nova"; texto: string; data: string; hora?: string; dur?: number } | { kind: "mover"; id: string; data: string; hora?: string };
export type Relatorio = {
  id: string;
  agente: string;
  titulo: string;
  texto: string;
  nivel: "info" | "alerta" | "proposta";
  proposta?: Proposta;
  /** pequena e reversível: pode ser aplicada sozinha no modo "agir" */
  pequeno?: boolean;
};
export type Atividade = { agente: string; status: Status; tarefa: string };
export type Plano = { nome: string; ritmo: string; passos: string[]; risco: string };
export type Operacao = { atividades: Record<string, Atividade>; relatorios: Relatorio[]; resumo: string; planos: { meta: string; recomendado: number; porque: string; planos: Plano[] }[] };

/** Andares da torre, de baixo para cima. */
export const ANDARES: { area: string; nome: string }[] = [
  { area: "Assistência pessoal", nome: "Assistência" },
  { area: "Educação", nome: "Educação" },
  { area: "Design e multimídia", nome: "Estúdio" },
  { area: "Engenharia", nome: "Engenharia" },
  { area: "Pesquisa e conhecimento", nome: "Pesquisa" },
  { area: "Imperium", nome: "Negócios" },
  { area: "Coordenação executiva", nome: "Diretoria" },
  { area: "Núcleo", nome: "Núcleo" },
];
export const agentesDoAndar = (area: string) => Object.keys(AGENTS).filter((id) => AGENTS[id].area === area);

const TREINO = /\b(treino|academia|muscula\w*|corrida|correr|caminhada|pedal|nata\w*|funcional|crossfit|yoga)\b/i;
const RODA_LIVRO: Record<string, string[]> = {
  Corpo: ["acsm-progressao", "oms-atividade"],
  Mente: ["meditacoes", "em-busca-de-sentido", "confissoes"],
  Sono: ["sono-7h", "tcc-i"],
  Dinheiro: ["psicologia-financeira", "homem-mais-rico"],
  Carreira: ["etica-nicomaco", "deep-work"],
  Estudos: ["make-it-stick", "suma-teologica"],
  Relações: ["etica-nicomaco", "vida-devota"],
  Lazer: ["grande-sertao", "irmaos-karamazov"],
};

/** Três caminhos para a mesma meta, do mais leve ao mais intenso. */
export function planos(meta: string): Plano[] {
  const m = meta.replace(/[.!]+$/, "");
  return [
    { nome: "Firme e leve", ritmo: "2 sessões de 20 min por semana", passos: [`Defina o primeiro passo concreto de “${m}”`, "Agende as duas sessões da semana", "Revise o avanço a cada 15 dias"], risco: "Lento: exige paciência para ver resultado." },
    { nome: "Equilibrado", ritmo: "3 sessões de 30 min por semana", passos: [`Quebre “${m}” em 4 marcos de uma semana`, "Sessões fixas em seg, qua e sex", "Revisão de domingo: o que funcionou, o que cortar"], risco: "Pede agenda protegida nos dias marcados." },
    { nome: "Intensivo", ritmo: "45 min por dia por 14 dias", passos: [`Sprint de 14 dias focado em “${m}”`, "Um entregável visível a cada 3 dias", "Pausa de 2 dias ao fim e nova avaliação"], risco: "Alto risco de desgaste se o resto da vida estiver apertado." },
  ];
}

const curto = (s: string, n = 46) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

export function operar(s: State, hojeIso: string, agoraMin: number, agora = new Date()): Operacao {
  const rel: Relatorio[] = [];
  const at: Record<string, Atividade> = {};
  const marca = (agente: string, status: Status, tarefa: string) => (at[agente] = { agente, status, tarefa });
  const amanha = somaDias(hojeIso, 1);
  const hojeL = doDia(s, hojeIso);
  const pendHoje = hojeL.filter((t) => !t.feito);

  /* Concórdia: agenda (conflitos e atrasos), com remarcação proposta */
  const conf = conflitos(s, hojeIso);
  for (const [a, b] of conf.slice(0, 3)) {
    const livre = horarioLivre(s, hojeIso, b.dur ?? 30, Math.max(agoraMin, toMin(a.hora!) + (a.dur ?? 30)));
    rel.push({
      id: `conflito:${a.id}:${b.id}`,
      agente: "concordia",
      titulo: "Conflito na agenda de hoje",
      texto: `“${curto(a.texto)}” (${a.hora}) e “${curto(b.texto)}” (${b.hora}) se sobrepõem.${livre ? ` Proponho mover a segunda para ${livre}.` : " Não há horário livre hoje; proponho amanhã."}`,
      nivel: "proposta",
      proposta: livre ? { kind: "mover", id: b.id, data: hojeIso, hora: livre } : { kind: "mover", id: b.id, data: amanha },
      pequeno: true,
    });
  }
  const atr = atrasadas(s, hojeIso);
  for (const t of atr.slice(0, 3)) {
    const livre = horarioLivre(s, hojeIso, t.dur ?? 30, agoraMin + 15);
    rel.push({
      id: `atraso:${t.id}`,
      agente: "concordia",
      titulo: "Tarefa atrasada",
      texto: `“${curto(t.texto)}” era para ${dataBR(t.data)}. Proponho ${livre ? `hoje às ${livre}` : "amanhã"}.`,
      nivel: "proposta",
      proposta: livre ? { kind: "mover", id: t.id, data: hojeIso, hora: livre } : { kind: "mover", id: t.id, data: amanha },
      pequeno: true,
    });
  }
  /* Concórdia: dá horário ao que está solto hoje (pequeno e reversível) */
  const soltas = pendHoje.filter((t) => !t.hora);
  let cursor = Math.max(agoraMin + 15, 8 * 60);
  for (const t of soltas.slice(0, 3)) {
    const livre = horarioLivre(s, hojeIso, t.dur ?? 30, cursor);
    if (!livre) break;
    cursor = toMin(livre) + (t.dur ?? 30);
    rel.push({ id: `bloco:${t.id}`, agente: "concordia", titulo: "Tarefa sem horário", texto: `“${curto(t.texto)}” está solta hoje. Tarefa sem hora não acontece: proponho ${livre}.`, nivel: "proposta", proposta: { kind: "mover", id: t.id, data: hojeIso, hora: livre }, pequeno: true });
  }

  marca("concordia", conf.length || atr.length ? "relatando" : "trabalhando", conf.length ? `${conf.length} conflito(s) na agenda` : atr.length ? `${atr.length} tarefa(s) atrasada(s)` : `Agenda de hoje conferida: ${hojeL.length} item(ns), sem conflito`);

  /* Virtus: briefing do dia */
  const prox = proxima(s, hojeIso, agoraMin);
  const streak = streakOf(s, agora);
  rel.push({
    id: `briefing:${hojeIso}`,
    agente: "virtus",
    titulo: "Briefing do dia",
    texto: `${pendHoje.length ? `${pendHoje.length} pendente(s) hoje.` : "Nada pendente na agenda de hoje."} ${prox ? `Próximo: “${curto(prox.texto)}” às ${prox.hora}.` : ""} Sequência: ${streak} dia(s).`.replace(/\s+/g, " ").trim(),
    nivel: "info",
  });
  marca("virtus", "trabalhando", prox ? `Preparando: ${curto(prox.texto, 30)} (${prox.hora})` : "Briefing do dia pronto");

  /* Virtus: fechar o dia e proteger o sono */
  if (agoraMin >= 21 * 60 + 30) {
    for (const t of pendHoje.filter((t) => !t.hora || toMin(t.hora) < agoraMin).slice(0, 3)) {
      rel.push({ id: `fechar:${hojeIso}:${t.id}`, agente: "virtus", titulo: "Fechar o dia", texto: `“${curto(t.texto)}” não saiu hoje. Proponho amanhã; agora é hora de desligar e dormir.`, nivel: "proposta", proposta: { kind: "mover", id: t.id, data: amanha }, pequeno: true });
    }
  }
  const tarde = [...hojeL, ...doDia(s, amanha)].filter((t) => !t.feito && t.hora && toMin(t.hora) >= 23 * 60);
  if (tarde.length) rel.push({ id: `sono:${tarde[0].id}`, agente: "virtus", titulo: "Compromisso depois das 23h", texto: `“${curto(tarde[0].texto)}” às ${tarde[0].hora} corta o seu sono. Antecipe ou passe para o dia seguinte.`, nivel: "alerta" });

  /* Prime: metas sem nenhum passo agendado → primeiro passo proposto */
  const abertas = s.goals.filter((g) => !g.feito);
  const futuras = s.tarefas.filter((t) => !t.feito && t.data >= hojeIso);
  const semPasso = abertas.filter((g) => !futuras.some((t) => t.texto.toLowerCase().includes(g.texto.toLowerCase().slice(0, 14))));
  for (const g of semPasso.slice(0, 2)) {
    const hora = horarioLivre(s, amanha, 30, 9 * 60) ?? undefined;
    rel.push({
      id: `passo:${g.id}`,
      agente: "prime",
      titulo: "Meta sem próximo passo",
      texto: `“${curto(g.texto)}” não tem nada agendado. Proponho 30 min amanhã${hora ? ` às ${hora}` : ""} para o primeiro passo.`,
      nivel: "proposta",
      proposta: { kind: "nova", texto: `Primeiro passo: ${g.texto}`.slice(0, 90), data: amanha, hora, dur: 30 },
    });
  }
  marca("prime", semPasso.length ? "relatando" : abertas.length ? "trabalhando" : "aguardando", semPasso.length ? `${semPasso.length} meta(s) sem próximo passo` : abertas.length ? `Acompanhando ${abertas.length} meta(s)` : "Sem metas abertas: defina uma em Hoje");

  /* Invictus: três planos para as metas abertas, com recomendação */
  const planosMetas = abertas.slice(0, 3).map((g) => {
    const recomendado = streak >= 7 ? 2 : streak >= 3 ? 1 : 0;
    const porque = streak >= 7 ? `Sua sequência é de ${streak} dias: há fôlego para acelerar.` : streak >= 3 ? `Sequência de ${streak} dias: ritmo regular sustenta melhor.` : "Sem sequência firme ainda: começar leve aumenta a chance de manter.";
    return { meta: g.texto, recomendado, porque, planos: planos(g.texto) };
  });
  marca("invictus", planosMetas.length ? "trabalhando" : "aguardando", planosMetas.length ? `Três planos para “${curto(planosMetas[0].meta, 26)}”` : "Aguardando uma meta para planejar");

  /* Rocky: treino nos próximos 3 dias */
  const temTreino = s.tarefas.some((t) => !t.feito && t.data >= hojeIso && t.data <= somaDias(hojeIso, 3) && TREINO.test(t.texto));
  if (!temTreino) {
    const hora = horarioLivre(s, amanha, 45, 17 * 60) ?? horarioLivre(s, amanha, 45, 6 * 60) ?? undefined;
    rel.push({ id: `treino:${hojeIso}`, agente: "rocky", titulo: "Sem treino nos próximos 3 dias", texto: `Proponho 45 min de treino amanhã${hora ? ` às ${hora}` : ""}. Movimento regular protege o sono e o humor.`, nivel: "proposta", proposta: { kind: "nova", texto: "Treino", data: amanha, hora, dur: 45 } });
  }
  marca("rocky", temTreino ? "trabalhando" : "relatando", temTreino ? "Treino da semana agendado" : "Sem treino agendado: proposta pronta");

  /* Honor: auditoria honesta da semana */
  const sem = semana(s, somaDias(hojeIso, -6));
  const tot = sem.reduce((a, d) => a + d.total, 0);
  const fei = sem.reduce((a, d) => a + d.feitas, 0);
  const taxa = tot ? Math.round((fei / tot) * 100) : 0;
  rel.push({ id: `auditoria:${hojeIso}`, agente: "honor", titulo: "Auditoria dos últimos 7 dias", texto: tot ? `${fei} de ${tot} tarefas concluídas (${taxa}%). ${taxa < 50 ? "A agenda está maior que a semana: corte ou remarque antes de adicionar." : taxa < 80 ? "Bom ritmo; proteja os blocos que mais falham." : "Execução forte. Mantenha o padrão e não encha demais."}` : "Sem tarefas nos últimos 7 dias: não há o que auditar ainda.", nivel: taxa && taxa < 50 ? "alerta" : "info" });
  marca("honor", "trabalhando", tot ? `Execução da semana: ${taxa}%` : "Auditoria: sem dados da semana");

  /* Honor: revisão pós-ação aos domingos */
  if (agora.getDay() === 0) rel.push({ id: `revisao:${hojeIso}`, agente: "honor", titulo: "Revisão da semana", texto: "Domingo é dia de revisão: o que era esperado, o que aconteceu, por que houve diferença, o que manter e o que cortar. Escreva /revisao na conversa e eu conduzo em 10 minutos.", nivel: "info" });

  /* Logos: leitura recomendada pela área mais baixa da roda */
  const roda = Object.entries(s.roda).sort((a, b) => a[1] - b[1]);
  if (roda.length) {
    const [area, nota] = roda[0];
    const id = (RODA_LIVRO[area] ?? []).find((x) => LIBRARY.some((l) => l.id === x));
    const livro = LIBRARY.find((l) => l.id === id);
    if (livro) rel.push({ id: `leitura:${area}:${livro.id}`, agente: "logos", titulo: `Leitura para ${area} (nota ${nota})`, texto: `“${livro.titulo}”, de ${livro.autor}. ${livro.aplicar}`, nivel: "info" });
    marca("logos", "trabalhando", `Leitura escolhida para ${area}`);
  } else marca("logos", "aguardando", "Preencha a Roda da Vida no Lab");

  /* Aurélio e Constantino: aulas concluídas e média */
  const notas = Object.values(s.aulas);
  const media = notas.length ? Math.round(notas.reduce((a, b) => a + b, 0) / notas.length) : 0;
  marca("aurelio", notas.length ? "trabalhando" : "aguardando", notas.length ? `${notas.length} aula(s) concluída(s), média ${media}` : "Pronto para montar um plano de estudo");
  marca("constantino", notas.length && media < 70 ? "trabalhando" : "aguardando", notas.length && media < 70 ? "Preparando revisão: média abaixo de 70" : "Sala de aula livre");
  marca("legacy", s.favoritos.length ? "trabalhando" : "aguardando", s.favoritos.length ? `${s.favoritos.length} obra(s) favorita(s) para revisar` : "Sem favoritos para revisar");

  /* Sentinela: privacidade */
  marca("sentinela", "trabalhando", "Dados só neste navegador; nada enviado sem pedido");

  /* Negócios: só trabalham se houver meta de dinheiro ou carreira */
  const negocio = abertas.find((g) => g.area === "Dinheiro" || g.area === "Carreira");
  for (const id of ["magno", "apogeu", "royal", "courage", "spartacus", "colosso"]) marca(id, negocio ? (id === "magno" ? "trabalhando" : "aguardando") : "aguardando", negocio && id === "magno" ? `Analisando “${curto(negocio.texto, 28)}”` : "Pronto quando você precisar");

  /* Max: resumo executivo */
  const alertas = rel.filter((r) => r.nivel !== "info").length;
  const resumo = alertas ? `${alertas} ponto(s) pedem sua decisão. ${pendHoje.length} tarefa(s) pendente(s) hoje.` : `Tudo em ordem. ${pendHoje.length} tarefa(s) pendente(s) hoje${prox ? `, a próxima às ${prox.hora}` : ""}.`;
  marca("max", alertas ? "relatando" : "trabalhando", alertas ? `${alertas} decisão(ões) para você` : "Coordenando a equipe");

  /* Ordens dadas pelo usuário têm prioridade sobre a rotina do agente */
  for (const o of [...(s.operacao?.ordens ?? [])].reverse()) {
    if (o.status === "trabalhando") marca(o.agente, "trabalhando", `Cumprindo ordem: ${curto(o.pedido, 34)}`);
    else if (o.status === "entregue" && !o.aplicada) marca(o.agente, "relatando", `Entrega pronta: ${curto(o.pedido, 34)}`);
  }

  for (const id of Object.keys(AGENTS)) if (!at[id]) marca(id, "aguardando", "Pronto quando você precisar");
  return { atividades: at, relatorios: rel, resumo, planos: planosMetas };
}

/** Aplica uma proposta (sempre por decisão do usuário ou, no modo "agir", só as pequenas). */
export function aplicar(s: State, p: Proposta): State {
  if (p.kind === "nova") return addTask(s, { texto: p.texto, data: p.data, hora: p.hora, dur: p.dur });
  if (!s.tarefas.some((t) => t.id === p.id)) return s;
  return { ...s, tarefas: s.tarefas.map((t) => (t.id === p.id ? { ...t, data: p.data, ...(p.hora ? { hora: p.hora } : {}) } : t)) };
}

/* ------------------------------------------------------------ preferências */
const opDe = (s: State) => s.operacao ?? { autonomia: "sugerir" as const, dispensados: [], log: [] };
export const autonomiaDe = (s: State) => opDe(s).autonomia;
export const dispensadosDe = (s: State) => opDe(s).dispensados;
export const logDe = (s: State) => opDe(s).log;
export const setAutonomia = (s: State, autonomia: "sugerir" | "agir"): State => ({ ...s, operacao: { ...opDe(s), autonomia } });
export const dispensar = (s: State, id: string): State => {
  const o = opDe(s);
  return o.dispensados.includes(id) ? s : { ...s, operacao: { ...o, dispensados: [...o.dispensados, id.slice(0, 120)].slice(-200) } };
};
export const registrar = (s: State, texto: string, quando = Date.now()): State => {
  const o = opDe(s);
  return { ...s, operacao: { ...o, log: [{ quando, texto: texto.slice(0, 200) }, ...o.log].slice(0, 40) } };
};

export const descreverProposta = (p: Proposta, s: State) =>
  p.kind === "nova" ? `Criar “${curto(p.texto)}” em ${dataBR(p.data)}${p.hora ? ` às ${p.hora}` : ""}` : `Mover “${curto(s.tarefas.find((t) => t.id === p.id)?.texto ?? "tarefa")}” para ${dataBR(p.data)}${p.hora ? ` às ${p.hora}` : ""}`;

export { fmtMin };
