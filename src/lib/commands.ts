import { somaDias } from "./calc";
import type { ModeId } from "./security";

/**
 * Interpretador de comandos em português: transforma uma frase em uma ação do app.
 * Roda no navegador, sem IA e sem rede. Só reconhece frases que COMEÇAM com um verbo de comando
 * (adicione, abra, agende, conclua...). Todo o resto vai para a conversa normalmente.
 */

export type TabId = "chat" | "hoje" | "aula" | "lab" | "pesquisa" | "biblioteca" | "perfil";

export type Action =
  | { kind: "addTask"; texto: string; data: string; hora?: string; dur?: number; prio?: 1 | 2 | 3 }
  | { kind: "addGoal"; area: string; texto: string }
  | { kind: "doneTask"; q: string }
  | { kind: "removeTask"; q: string }
  | { kind: "openTab"; tab: TabId }
  | { kind: "setMode"; mode: ModeId }
  | { kind: "timer"; min: number }
  | { kind: "stopTimer" }
  | { kind: "agenda"; data: string }
  | { kind: "search"; q: string }
  | { kind: "library"; q: string }
  | { kind: "aula"; q: string }
  | { kind: "agente"; id: string };

export type Interpretation = { action: Action; preview: string };

export const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const DIAS = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
const DIAS_NOME = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDe = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Texto amigável de uma data relativa a hoje. */
export function rotuloData(iso: string, hoje: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const dd = `${pad(d)}/${pad(m)}`;
  if (iso === hoje) return `hoje (${dd})`;
  if (iso === somaDias(hoje, 1)) return `amanhã (${dd})`;
  if (iso === somaDias(hoje, 2)) return `depois de amanhã (${dd})`;
  return `${DIAS_NOME[dt.getDay()]} (${dd})`;
}

type Span = [number, number];

/** Região reconhecida: onde está no texto e o que significa. */
function findDate(n: string, hojeIso: string, now: Date): { iso: string; span: Span } | null {
  let m: RegExpExecArray | null;
  if ((m = /\bdepois de amanha\b/.exec(n))) return { iso: somaDias(hojeIso, 2), span: [m.index, m.index + m[0].length] };
  if ((m = /\bamanha\b/.exec(n))) return { iso: somaDias(hojeIso, 1), span: [m.index, m.index + m[0].length] };
  if ((m = /\bhoje\b/.exec(n))) return { iso: hojeIso, span: [m.index, m.index + m[0].length] };
  if ((m = /\b(?:daqui a|em)\s+(\d{1,3})\s+dias?\b/.exec(n))) return { iso: somaDias(hojeIso, Number(m[1])), span: [m.index, m.index + m[0].length] };
  if ((m = /\b(?:na\s+)?(?:semana que vem|proxima semana)\b/.exec(n))) return { iso: somaDias(hojeIso, 7), span: [m.index, m.index + m[0].length] };
  // 15/12 ou 15/12/2026
  if ((m = /\b(?:dia\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(n))) {
    const d = Number(m[1]), mo = Number(m[2]);
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) {
      let y = m[3] ? Number(m[3]) : now.getFullYear();
      if (y < 100) y += 2000;
      let dt = new Date(y, mo - 1, d);
      if (!m[3] && isoDe(dt) < hojeIso) dt = new Date(y + 1, mo - 1, d);
      if (dt.getMonth() === mo - 1) return { iso: isoDe(dt), span: [m.index, m.index + m[0].length] };
    }
  }
  // 15 de dezembro
  const re = new RegExp(`\\b(?:dia\\s+)?(\\d{1,2})\\s+de\\s+(${MESES.join("|")})\\b`);
  if ((m = re.exec(n))) {
    const d = Number(m[1]), mo = MESES.indexOf(m[2]);
    let dt = new Date(now.getFullYear(), mo, d);
    if (isoDe(dt) < hojeIso) dt = new Date(now.getFullYear() + 1, mo, d);
    if (d >= 1 && dt.getMonth() === mo) return { iso: isoDe(dt), span: [m.index, m.index + m[0].length] };
  }
  // dia 15
  if ((m = /\bdia\s+(\d{1,2})\b/.exec(n))) {
    const d = Number(m[1]);
    if (d >= 1 && d <= 31) {
      let dt = new Date(now.getFullYear(), now.getMonth(), d);
      if (isoDe(dt) < hojeIso) dt = new Date(now.getFullYear(), now.getMonth() + 1, d);
      return { iso: isoDe(dt), span: [m.index, m.index + m[0].length] };
    }
  }
  // dia da semana: sempre a próxima ocorrência futura
  const dw = new RegExp(`\\b(?:na\\s+|no\\s+|neste\\s+|nesta\\s+)?(${DIAS.join("|")})(?:-feira)?(?:\\s+(?:que vem|proxima|proximo))?\\b`);
  if ((m = dw.exec(n))) {
    const alvo = DIAS.indexOf(m[1]);
    let add = (alvo - now.getDay() + 7) % 7;
    if (add === 0) add = 7;
    return { iso: somaDias(hojeIso, add), span: [m.index, m.index + m[0].length] };
  }
  return null;
}

function findTime(n: string): { hora: string; span: Span } | null {
  let m: RegExpExecArray | null;
  if ((m = /\bmeio[- ]dia\b/.exec(n))) return { hora: "12:00", span: [m.index, m.index + m[0].length] };
  if ((m = /\bmeia[- ]noite\b/.exec(n))) return { hora: "00:00", span: [m.index, m.index + m[0].length] };
  const periodo = (h: number, after: string) => {
    if (/^\s*(?:da|de)\s+(?:tarde|noite)/.test(after) && h < 12) return h + 12;
    return h;
  };
  // 14:30, 14h30, 14h, 9 horas
  if ((m = /\b(?:as\s+|a\s+)?(\d{1,2})\s*(?:h|:|horas?)\s*(\d{2})?\b(\s*(?:da|de)\s+(?:manha|tarde|noite))?/.exec(n))) {
    const h = periodo(Number(m[1]), m[3] ?? ""), mi = m[2] ? Number(m[2]) : 0;
    if (h <= 23 && mi <= 59) return { hora: `${pad(h)}:${pad(mi)}`, span: [m.index, m.index + m[0].length] };
  }
  // "as 9 da noite" ou "as 15"
  if ((m = /\bas\s+(\d{1,2})\b(\s*(?:da|de)\s+(?:manha|tarde|noite))?/.exec(n))) {
    const h = periodo(Number(m[1]), m[2] ?? "");
    if (h <= 23) return { hora: `${pad(h)}:00`, span: [m.index, m.index + m[0].length] };
  }
  return null;
}

function findDur(n: string): { dur: number; span: Span } | null {
  const m = /\b(?:por|durante|de)\s+(\d{1,3})\s*(min(?:utos?)?|h(?:oras?)?)\b/.exec(n);
  if (!m) return null;
  const v = Number(m[1]);
  const dur = m[2].startsWith("h") ? v * 60 : v;
  return dur >= 5 && dur <= 720 ? { dur, span: [m.index, m.index + m[0].length] } : null;
}

function findPrio(n: string): { prio: 1 | 3; span: Span } | null {
  let m: RegExpExecArray | null;
  if ((m = /\b(?:urgente|urgentissimo|importante|prioridade alta|alta prioridade)\b/.exec(n))) return { prio: 1, span: [m.index, m.index + m[0].length] };
  if ((m = /\b(?:sem pressa|prioridade baixa|baixa prioridade|quando der)\b/.exec(n))) return { prio: 3, span: [m.index, m.index + m[0].length] };
  return null;
}

/** Remove regiões de `orig` (mesmos índices de `n`, pois a normalização preserva o comprimento). */
function cut(orig: string, spans: Span[]) {
  let out = "";
  let last = 0;
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    if (a < last) continue;
    out += orig.slice(last, a) + " ";
    last = b;
  }
  return (out + orig.slice(last)).replace(/\s+/g, " ").trim();
}

const limpaTexto = (t: string) => {
  let s = t.replace(/^[\s,:;.\-–—]+|[\s,:;.\-–—]+$/g, "");
  for (let i = 0; i < 3; i++) s = s.replace(/^(?:de|para|pra|que|a|o|as|os|um|uma|na|no|em|do|da)\s+/i, "").replace(/\s+(?:de|para|pra|que|a|o|as|os|um|uma|na|no|em|do|da|às|as|e)$/i, "");
  s = s.replace(/^[\s,:;.\-–—]+|[\s,:;.\-–—]+$/g, "");
  return s ? s[0].toUpperCase() + s.slice(1) : "";
};

const AREAS: [RegExp, string][] = [
  [/\b(correr|corrida|treino|treinar|peso|emagrec|saude|dieta|dormir|sono|academia)\b/, "Saúde"],
  [/\b(meditar|ansiedade|terapia|mente|humor|estresse)\b/, "Mente"],
  [/\b(dinheiro|guardar|investir|reserva|divida|dividas|salario|economizar)\b/, "Dinheiro"],
  [/\b(carreira|emprego|promocao|curriculo|trabalho|cliente)\b/, "Carreira"],
  [/\b(estudar|estudo|curso|prova|aprender|ler|livro)\b/, "Estudos"],
];

const MODO_ALIAS: [RegExp, ModeId][] = [
  [/\b(central|jarvis|geral)\b/, "jarvis"],
  [/\b(treino|musculacao|exercicio)\b/, "treino"],
  [/\b(nutricao|alimentacao|dieta)\b/, "nutricao"],
  [/\bsono\b/, "sono"],
  [/\b(mente|mental|emocional)\b/, "mente"],
  [/\b(financas|dinheiro|financeiro)\b/, "financas"],
  [/\bcarreira\b/, "carreira"],
  [/\bestudos?\b/, "estudos"],
  [/\b(planejador|planejamento)\b/, "planejador"],
  [/\bhabitos?\b/, "habitos"],
];

const ABAS: [RegExp, TabId][] = [
  [/\b(agenda|hoje|tarefas?|missoes|metas?|compromissos)\b/, "hoje"],
  [/\b(aula|sala de aula|curso)\b/, "aula"],
  [/\b(laboratorio|lab)\b/, "lab"],
  [/\bpesquisa\b/, "pesquisa"],
  [/\b(biblioteca|livros)\b/, "biblioteca"],
  [/\bperfil\b/, "perfil"],
  [/\b(conversa|chat)\b/, "chat"],
];

const NOMES_AGENTES = ["max", "invictus", "prime", "honor", "sentinela", "logos", "yasaf", "knight", "sirius", "maestro", "vulcanus", "tita", "aurelio", "constantino", "legacy", "virtus", "concordia", "elo", "rocky", "magno", "apogeu", "royal", "courage", "spartacus", "colosso", "brasao", "solis"];

const FILLER = /^(?:(?:ei|oi|ola|max|maximus|jarvis)[,!\s]+)?(?:por favor[,\s]+|pode\s+|poderia\s+|consegue\s+|vamos\s+)?/;

/** Interpreta uma frase. Retorna null quando não é um comando (vai para a conversa). */
export function interpret(texto: string, now: Date = new Date()): Interpretation | null {
  const orig0 = texto.normalize("NFC").replace(/\s+/g, " ").trim();
  if (!orig0 || orig0.length > 300 || orig0.startsWith("/")) return null;
  const hojeIso = isoDe(now);
  const n0 = norm(orig0);
  const pre = FILLER.exec(n0)?.[0].length ?? 0;
  const orig = orig0.slice(pre);
  const n = n0.slice(pre);
  let m: RegExpExecArray | null;

  /* ---- parar cronômetro / foco ---- */
  if (/^(?:para|pare|parar|cancela|cancele|cancelar|encerra|encerre)\s+(?:o\s+)?(?:foco|timer|cronometro|pomodoro|temporizador)\b/.test(n)) {
    return { action: { kind: "stopTimer" }, preview: "Parar o cronômetro de foco" };
  }
  /* ---- cronômetro / foco ---- */
  if (n.length < 60 && (m = /^(inicia(?:r)?|comeca(?:r)?|liga(?:r)?|ativa(?:r)?|coloca(?:r)?)?\s*(?:um\s+|o\s+)?(foco|pomodoro|cronometro|timer|temporizador)\b(.*)$/.exec(n))) {
    const min = /(\d{1,3})\s*(?:min|minutos?|m)?\b/.exec(m[3]);
    if (m[1] || min) {
      const v = min ? Number(min[1]) : 25;
      if (v >= 1 && v <= 180) return { action: { kind: "timer", min: v }, preview: `Iniciar foco de ${v} minutos` };
    }
  }

  /* ---- consultar agenda ---- */
  if (
    (m = /^(?:o que|que)\s+(?:eu\s+)?(?:tenho|tem)\s+(?:pra|para|de|na|no)?\s*(?:fazer\s+)?(hoje|amanha|depois de amanha)?/.exec(n)) &&
    /\b(hoje|amanha|agenda)\b/.test(n)
  ) {
    const d = n.includes("depois de amanha") ? 2 : n.includes("amanha") ? 1 : 0;
    return { action: { kind: "agenda", data: somaDias(hojeIso, d) }, preview: "Mostrar a agenda" };
  }
  if ((m = /^(?:mostra|mostre|mostrar|ver|abre|abra|abrir|qual (?:e )?a)?\s*(?:a\s+|minha\s+)?agenda(?:\s+(?:de|para|pra)\s+(hoje|amanha|depois de amanha))?\s*\??$/.exec(n))) {
    const d = m[1] === "depois de amanha" ? 2 : m[1] === "amanha" ? 1 : 0;
    return { action: { kind: "agenda", data: somaDias(hojeIso, d) }, preview: "Mostrar a agenda" };
  }

  /* ---- concluir / apagar tarefa ---- */
  if ((m = /^(?:conclui|conclua|concluir|finaliza|finalize|finalizar|marca como feit[oa]|marque como feit[oa]|terminei|ja fiz|fiz)\s+(?:a\s+|o\s+)?(?:tarefa\s+)?(.{2,80})$/.exec(n))) {
    const q = orig.slice(n.length - m[1].length).trim();
    return { action: { kind: "doneTask", q }, preview: `Concluir a tarefa “${q}”` };
  }
  if ((m = /^(?:apaga|apague|apagar|remove|remova|remover|exclui|exclua|excluir|deleta|delete|cancela|cancele|cancelar)\s+(?:a\s+|o\s+)?(?:tarefa|lembrete|compromisso|reuniao)\s+(.{2,80})$/.exec(n))) {
    const q = orig.slice(n.length - m[1].length).trim();
    return { action: { kind: "removeTask", q }, preview: `Apagar a tarefa “${q}”` };
  }

  /* ---- meta ---- */
  if ((m = /^(?:adiciona|adicione|adicionar|anota|anote|anotar|cria|crie|criar|nova|novo)\s+(?:uma\s+|um\s+)?(?:nova\s+|novo\s+)?(?:meta|objetivo)\s*(?:de|para|:)?\s*(.{3,90})$/.exec(n))) {
    const texto = limpaTexto(orig.slice(n.length - m[1].length));
    const area = AREAS.find(([re]) => re.test(n))?.[1] ?? "Outra";
    if (texto) return { action: { kind: "addGoal", area, texto: texto.slice(0, 90) }, preview: `Criar meta “${texto.slice(0, 90)}” (${area})` };
  }

  /* ---- tarefa / compromisso ---- */
  const verbo =
    /^(?:adiciona|adicione|adicionar|anota|anote|anotar|cria|crie|criar|agenda|agende|agendar|marca|marque|marcar|coloca|coloque|colocar|insere|insira|inserir|me lembra|me lembre|me lembrar|lembra|lembre|lembrar)\b/.exec(n);
  const rotulo = /^(?:tarefa|lembrete)\s*[:\-]\s*/.exec(n);
  if (verbo || rotulo) {
    const head = (verbo ?? rotulo)![0].length;
    let rest = n.slice(head);
    let restOrig = orig.slice(head);
    const obj = /^\s*(?:na\s+|no\s+|em\s+|pra\s+|para\s+)?(?:minha\s+)?(?:agenda\s+)?(?:uma?\s+)?(?:nova\s+|novo\s+)?(tarefa|lembrete|compromisso|reuniao|evento|consulta)?\s*(?:(?:de|para|pra|que)\s+|:)?\s*/.exec(rest);
    const objeto = obj?.[1];
    if (obj) {
      rest = rest.slice(obj[0].length);
      restOrig = restOrig.slice(obj[0].length);
    }
    const spans: Span[] = [];
    const d = findDate(rest, hojeIso, now);
    const t = findTime(rest);
    const du = findDur(rest);
    const p = findPrio(rest);
    for (const x of [d, t, du, p]) if (x) spans.push(x.span);
    // "agenda/marca X" só vale como tarefa se parece compromisso (tem data/hora ou palavra de objeto)
    const verboSolto = verbo && /^(?:agenda|agende|agendar|marca|marque|marcar|coloca|coloque|colocar|insere|insira|inserir)$/.test(verbo[0]);
    if (verboSolto && !objeto && !d && !t) return null;
    const palavras = cut(restOrig, spans);
    let texto = limpaTexto(palavras);
    if (objeto && /^(reuniao|consulta|evento)$/.test(objeto) && texto && !norm(texto).startsWith(objeto)) {
      texto = `${objeto === "reuniao" ? "Reunião" : objeto[0].toUpperCase() + objeto.slice(1)}: ${texto[0].toLowerCase()}${texto.slice(1)}`;
    } else if (objeto && /^(reuniao|consulta|evento)$/.test(objeto) && !texto) {
      texto = objeto === "reuniao" ? "Reunião" : objeto[0].toUpperCase() + objeto.slice(1);
    }
    if (texto) {
      const data = d?.iso ?? hojeIso;
      const action: Action = { kind: "addTask", texto: texto.slice(0, 90), data, ...(t ? { hora: t.hora } : {}), ...(du ? { dur: du.dur } : {}), ...(p ? { prio: p.prio } : {}) };
      const quando = `${rotuloData(data, hojeIso)}${t ? ` às ${t.hora}` : ""}`;
      return { action, preview: `Criar tarefa “${texto.slice(0, 90)}” para ${quando}${p ? (p.prio === 1 ? " · prioridade alta" : " · prioridade baixa") : ""}` };
    }
  }

  /* ---- agente ---- */
  if ((m = new RegExp(`^(?:fala|falar|chama|chamar|ativa|ative|ativar|quero falar com|passa para|passe para)\\s+(?:com\\s+)?(?:o\\s+|a\\s+)?(?:agente\\s+)?(${NOMES_AGENTES.join("|")})\\s*$`).exec(n))) {
    return { action: { kind: "agente", id: m[1] }, preview: `Chamar o especialista ${m[1][0].toUpperCase()}${m[1].slice(1)}` };
  }

  /* ---- modo ---- */
  if ((m = /^(?:modo|muda(?:r)? (?:para|pro)|troca(?:r)? (?:para|pro)|ativa(?:r)? (?:o )?modo|vai para o modo|abre o modo)\s+(?:o\s+|de\s+)?(.{2,30})$/.exec(n))) {
    const alvo = MODO_ALIAS.find(([re]) => re.test(m![1]));
    if (alvo) return { action: { kind: "setMode", mode: alvo[1] }, preview: `Trocar para o modo ${alvo[1]}` };
  }

  /* ---- abas ---- */
  if ((m = /^(?:abre|abra|abrir|mostra|mostre|mostrar|va para|vai para|ir para|ver|quero ver|leva(?:r)? (?:para|pra))\s+(?:a\s+|o\s+|as\s+|os\s+|minha\s+|meu\s+)?(?:aba\s+|tela\s+|painel\s+)?(.{2,30})$/.exec(n))) {
    const alvo = ABAS.find(([re]) => re.test(m![1]));
    if (alvo) return { action: { kind: "openTab", tab: alvo[1] }, preview: `Abrir ${alvo[1] === "hoje" ? "Hoje" : alvo[1] === "chat" ? "Conversa" : alvo[1]}` };
  }

  /* ---- pesquisa / biblioteca / aula ---- */
  if ((m = /^(?:pesquisa|pesquise|pesquisar|busca|busque|buscar|procura|procure|procurar)\s+(?:por\s+|sobre\s+)?(?!estruturada)(.{2,80})$/.exec(n))) {
    const q = orig.slice(n.length - m[1].length).trim();
    return { action: { kind: "search", q }, preview: `Pesquisar “${q}”` };
  }
  if ((m = /^(?:livros?|me indica(?:r)? livros?|indique livros?|recomenda(?:r)? livros?|quero (?:ler )?livros?|procura(?:r)? livros?)\s*(?:sobre|de|do|da)?\s*(.{0,80})$/.exec(n))) {
    const q = orig.slice(n.length - m[1].length).trim();
    return { action: { kind: "library", q }, preview: q ? `Buscar livros sobre “${q}”` : "Abrir a Biblioteca" };
  }
  if ((m = /^(?:quero aprender|me ensina(?:r)?|ensina(?:r)?|inicia(?:r)? aula|comeca(?:r)? aula|aula|aprender)\s+(?:sobre\s+|de\s+|a\s+)?(.{2,80})$/.exec(n))) {
    const q = orig.slice(n.length - m[1].length).trim();
    return { action: { kind: "aula", q }, preview: `Ir para a aula sobre “${q}”` };
  }
  return null;
}
