import { somaDias } from "./calc";
import type { ModeId } from "./security";
import { CORES, type Alvo, type Dir, type Forma } from "./studio";

/**
 * Interpretador de comandos em português: transforma uma frase em uma ação do app.
 * Roda no navegador, sem IA e sem rede. Só reconhece frases que COMEÇAM com um verbo de comando
 * (adicione, abra, agende, conclua...). Todo o resto vai para a conversa normalmente.
 */

export type TabId = "chat" | "hoje" | "imperio" | "conexoes" | "aula" | "estudio" | "midia" | "camera" | "cerebro" | "lab" | "pesquisa" | "biblioteca" | "cripto" | "fabrica" | "perfil";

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
  | { kind: "agente"; id: string }
  | { kind: "ordem"; agente: string; pedido: string }
  | { kind: "estAdd"; forma: Forma; n: number; cor?: string; esc?: number; pos?: [number, number, number] }
  | { kind: "estMudar"; alvo: Alvo; cor?: string; fator?: number; dir?: Dir }
  | { kind: "estRemover"; alvo: Alvo }
  | { kind: "estCasa" }
  | { kind: "estIA"; desc: string }
  | { kind: "imagem"; prompt: string }
  | { kind: "video"; prompt: string }
  | { kind: "cerebro"; tipo: "url" | "busca" | "pensar"; texto: string }
  | { kind: "ligar"; quando: number }
  | { kind: "cancelarLigacao" }
  | { kind: "pc"; tipo: "listar" | "ler"; caminho: string }
  | { kind: "jarvis" };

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
  [/\b(espiritualidade|espiritual|fe|oracao|oracoes)\b/, "espiritualidade"],
  [/\b(financas|dinheiro|financeiro)\b/, "financas"],
  [/\bcarreira\b/, "carreira"],
  [/\bestudos?\b/, "estudos"],
  [/\b(planejador|planejamento)\b/, "planejador"],
  [/\b(habitos?|rotina)\b/, "habitos"],
];

const ABAS: [RegExp, TabId][] = [
  [/\b(agenda|hoje|tarefas?|missoes|metas?|compromissos)\b/, "hoje"],
  [/\b(imperio|torre|escritorio|agentes)\b/, "imperio"],
  [/\b(camera|webcam|gestos?)\b/, "camera"],
  [/\b(conexoes|conexao|integracoes|spotify|youtube|cofre|sincronizacao|ponte do pc|meu pc|computador)\b/, "conexoes"],
  [/\b(fabrica|e-?book|marketing|vendas|funil|roteiro|criacao de produtos?|canal dark|canais dark|canal de historia|canais de historia|canal sem rosto|canais sem rosto)\b/, "fabrica"],
  [/\b(aula|sala de aula|curso)\b/, "aula"],
  [/\b(estudio|cena 3d|modelagem)\b/, "estudio"],
  [/\b(midia|editor de video|editar video|editar audio|editor de audio)\b/, "midia"],
  [/\b(cerebro|rede neural|redes neurais|memoria)\b/, "cerebro"],
  [/\b(laboratorio|lab)\b/, "lab"],
  [/\bpesquisa\b/, "pesquisa"],
  [/\b(biblioteca|livros)\b/, "biblioteca"],
  [/\bperfil\b/, "perfil"],
  [/\b(conversa|chat)\b/, "chat"],
];

const NOMES_AGENTES = ["max", "invictus", "prime", "honor", "sentinela", "logos", "yasaf", "knight", "sirius", "maestro", "vulcanus", "tita", "aurelio", "constantino", "legacy", "virtus", "concordia", "elo", "rocky", "magno", "apogeu", "royal", "courage", "spartacus", "colosso", "brasao", "solis"];

const FILLER = /^(?:(?:ei|oi|ola|max|maximus|jarvis)[,!\s]+)?(?:por favor[,\s]+|pode\s+|poderia\s+|consegue\s+|vamos\s+)?/;


/* ------------------------------------------------------------------ estúdio 3D */
const FORMA_PALAVRAS: [RegExp, Forma][] = [
  [/\b(?:cubos?|caixas?)\b/, "cubo"],
  [/\b(?:esferas?|bolas?)\b/, "esfera"],
  [/\b(?:cilindros?|tubos?|colunas?)\b/, "cilindro"],
  [/\bcones?\b/, "cone"],
  [/\b(?:toros?|rosca|aneis|anel|donut)\b/, "toro"],
  [/\b(?:chao|piso)\b/, "plano"],
];
const NOME_FORMA: Record<Forma, string> = { cubo: "cubo", esfera: "esfera", cilindro: "cilindro", cone: "cone", toro: "toro", plano: "plano" };
const achaForma = (n: string): Forma | null => {
  for (const [re, f] of FORMA_PALAVRAS) if (re.test(n)) return f;
  return /\bplano\b/.test(n) && !/\bplano\s+(?:de|para|pra|do|da)\b/.test(n) && achaCor(n) ? "plano" : null;
};
const FORMAS_COR = (c: string) => (c === "azul" ? "(?:azul|azuis)" : c.endsWith("o") ? `${c.slice(0, -1)}[oa]s?` : c === "marrom" ? "(?:marrom|marrons)" : `${c}s?`);
const COR_RE = Object.keys(CORES).map((c) => [c, new RegExp(`\\b${FORMAS_COR(c)}\\b`)] as const);
const achaCor = (n: string): string | undefined => {
  const k = COR_RE.find(([, re]) => re.test(n));
  return k ? CORES[k[0]] : undefined;
};
const corDe = (palavra: string): string | undefined => COR_RE.find(([, re]) => re.test(palavra))?.[0] && CORES[COR_RE.find(([, re]) => re.test(palavra))![0]];
const TAMANHOS: [RegExp, number][] = [[/\b(?:minusculo|minuscula|bem pequeno|bem pequena)\b/, 0.4], [/\b(?:pequeno|pequena|mini)\b/, 0.65], [/\b(?:grande)\b/, 1.8], [/\b(?:enorme|gigante|bem grande)\b/, 2.8]];
const POSICOES: [RegExp, [number, number, number], string][] = [
  [/\b(?:a|à|na|para a)?\s*esquerda\b/, [-2.8, 0, 0], "à esquerda"],
  [/\b(?:a|à|na|para a)?\s*direita\b/, [2.8, 0, 0], "à direita"],
  [/\b(?:na\s+)?frente\b/, [0, 0, 2.8], "na frente"],
  [/\b(?:ao\s+)?fundo\b|\batras\b/, [0, 0, -2.8], "ao fundo"],
];
const DIRS: [RegExp, Dir][] = [[/\besquerda\b/, "esquerda"], [/\bdireita\b/, "direita"], [/\bfrente\b/, "frente"], [/\b(?:fundo|tras)\b/, "atras"], [/\bcima\b/, "cima"], [/\bbaixo\b/, "baixo"]];

function alvoDe(n: string): Alvo | null {
  if (/\b(?:tudo|todos|todas|cena|estudio)\b/.test(n)) return "todos";
  const forma = achaForma(n);
  return forma ? { forma, cor: achaCor(n) } : null;
}
const rotuloAlvo = (a: Alvo) => (a === "todos" ? "tudo" : `${a.forma ?? "objeto"}${a.cor ? " " + (Object.entries(CORES).find(([, h]) => h === a.cor)?.[0] ?? "") : ""}`.trim());

function interpretarEstudio(n: string, orig: string): Interpretation | null {
  let m: RegExpExecArray | null;
  if (/\b(?:tarefa|lembrete|meta|compromisso|reuniao)\b/.test(n)) return null;
  if (/^(?:monta|monte|montar|faz|faca|fazer|cria|crie|criar)\s+(?:uma?\s+)?casa(?:inha)?\s*$/.test(n)) return { action: { kind: "estCasa" }, preview: "Montar uma casinha no estúdio 3D" };
  // por IA: "modele uma mesa de jantar", "gere um modelo 3d de um robô"
  if ((m = /^(?:modela|modele|modelar|(?:gera|gere|gerar|cria|crie|criar|faz|faca|fazer|monta|monte|montar)\s+(?:um\s+)?modelo\s+(?:3d\s+)?(?:de|do|da))\s+(?:um\s+|uma\s+)?(.{3,200})$/.exec(n))) {
    const desc = orig.slice(n.length - m[1].length).trim();
    return { action: { kind: "estIA", desc }, preview: `Pedir à IA um modelo 3D de “${desc.slice(0, 60)}”` };
  }
  if ((m = /^(?:limpa|limpe|limpar|esvazia|esvazie|apaga|apague)\s+(?:o\s+|a\s+|tudo\s+d[oa]\s+)?(?:estudio|cena)(?:\s+3d)?\s*$/.exec(n))) return { action: { kind: "estRemover", alvo: "todos" }, preview: "Limpar a cena do estúdio" };
  // criar
  if ((m = /^(?:cria|crie|criar|adiciona|adicione|adicionar|coloca|coloque|colocar|faz|faca|fazer|desenha|desenhe|desenhar|poe|ponha|monta|monte|montar|gera|gere)\s+(.{2,80})$/.exec(n))) {
    const resto = m[1];
    const forma = achaForma(resto);
    if (forma) {
      const q = /\b(\d{1,2}|dois|duas|tres|quatro|cinco)\b/.exec(resto);
      const num = q ? ({ dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5 } as Record<string, number>)[q[1]] ?? Number(q[1]) : 1;
      const cnt = Math.max(1, Math.min(5, num));
      const cor = achaCor(resto);
      const esc = TAMANHOS.find(([re]) => re.test(resto))?.[1];
      const pos = POSICOES.find(([re]) => re.test(resto));
      const partes = [`${cnt > 1 ? cnt + " " : ""}${NOME_FORMA[forma]}${cnt > 1 && forma !== "toro" ? "s" : ""}`];
      const corNome = cor ? Object.entries(CORES).find(([, h]) => h === cor)?.[0] : undefined;
      if (corNome) partes.push(corNome);
      if (esc) partes.push(esc < 1 ? "pequeno" : "grande");
      if (pos) partes.push(pos[2]);
      return {
        action: { kind: "estAdd", forma, n: cnt, ...(cor ? { cor } : {}), ...(esc ? { esc } : {}), ...(pos ? { pos: pos[1] as [number, number, number] } : {}) },
        preview: `Criar no estúdio 3D: ${partes.join(" ")}`,
      };
    }
  }
  // pintar
  if ((m = /^(?:pinta|pinte|pintar|muda|mude|mudar|troca|troque|trocar)\s+(?:a\s+cor\s+d[oa]s?\s+|d[oa]s?\s+|o\s+|a\s+|os\s+|as\s+)?(.{2,40}?)\s+(?:de|para|pra|em)\s+(?:cor\s+)?(\w+)$/.exec(n))) {
    const cor = corDe(m[2]);
    const alvo = alvoDe(m[1]);
    if (cor && alvo) return { action: { kind: "estMudar", alvo, cor }, preview: `Pintar ${rotuloAlvo(alvo)} de ${m[2]}` };
  }
  // tamanho
  if ((m = /^(aumenta|aumente|aumentar|cresce|cresca|diminui|diminua|diminuir|reduz|reduza|reduzir)\s+(?:o\s+|a\s+|os\s+|as\s+)?(.{2,40})$/.exec(n))) {
    const alvo = alvoDe(m[2]);
    if (alvo) {
      const maior = /^(?:aumenta|aumente|aumentar|cresce|cresca)/.test(m[1]);
      return { action: { kind: "estMudar", alvo, fator: maior ? 1.4 : 0.7 }, preview: `${maior ? "Aumentar" : "Diminuir"} ${rotuloAlvo(alvo)}` };
    }
  }
  // mover
  if ((m = /^(?:move|mova|mover|empurra|empurre|desloca|desloque)\s+(?:o\s+|a\s+|os\s+|as\s+)?(.{2,40}?)\s+(?:para|pra)\s+(?:a\s+|o\s+)?(esquerda|direita|frente|fundo|tras|cima|baixo)$/.exec(n))) {
    const alvo = alvoDe(m[1]);
    const dir = DIRS.find(([re]) => re.test(m![2]))?.[1];
    if (alvo && dir) return { action: { kind: "estMudar", alvo, dir }, preview: `Mover ${rotuloAlvo(alvo)} para ${m[2] === "tras" || m[2] === "fundo" ? "o fundo" : m[2]}` };
  }
  // apagar
  if ((m = /^(?:apaga|apague|apagar|remove|remova|remover|exclui|exclua|excluir|deleta|delete|tira|tire|tirar)\s+(?:o\s+|a\s+|os\s+|as\s+)?(.{2,40})$/.exec(n))) {
    const alvo = alvoDe(m[1]);
    if (alvo && (alvo === "todos" ? /\b(?:estudio|cena)\b/.test(m[1]) : true)) return { action: { kind: "estRemover", alvo }, preview: `Apagar ${rotuloAlvo(alvo)} do estúdio 3D` };
  }
  return null;
}

/** Quando ligar: "agora", "em 10 minutos", "às 7h", "amanhã às 6h30". Devolve o instante em milissegundos, ou null. */
export function quandoLigar(resto: string, now: Date): number | null {
  const r = resto.trim();
  if (!r || /^(?:agora|ja|agorinha|neste momento)$/.test(r)) return now.getTime() + 3000;
  let m: RegExpExecArray | null;
  if ((m = /\b(?:daqui a|daqui|em)\s+(\d{1,3})\s*(min(?:utos?)?|h(?:oras?)?)\b/.exec(r))) {
    const v = Number(m[1]) * (m[2].startsWith("h") ? 60 : 1);
    return v >= 1 && v <= 7 * 24 * 60 ? now.getTime() + v * 60_000 : null;
  }
  const hojeIso = isoDe(now);
  const t = findTime(r);
  const d = findDate(r, hojeIso, now);
  if (!t && !d) return null;
  const [h, mi] = (t?.hora ?? "08:00").split(":").map(Number);
  if (d) {
    const [y, mo, dia] = d.iso.split("-").map(Number);
    return new Date(y, mo - 1, dia, h, mi).getTime();
  }
  const alvo = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, mi);
  if (alvo.getTime() <= now.getTime() + 30_000) alvo.setDate(alvo.getDate() + 1);
  return alvo.getTime();
}

/** Texto da hora da ligação para a pré-visualização. */
export function rotuloLigacao(quando: number, now: Date): string {
  const d = new Date(quando);
  if (quando - now.getTime() <= 5000) return "agora";
  const hora = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const dia = isoDe(d);
  const hoje = isoDe(now);
  return dia === hoje ? `hoje às ${hora}` : `${rotuloData(dia, hoje)} às ${hora}`;
}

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

  /* ---- ligação: "me ligue às 7h" / "cancele a ligação" ---- */
  if ((m = /^(?:me\s+(?:liga|ligue|ligar|telefona|telefone|telefonar|chama|chame|chamar)|(?:liga|ligue|ligar|telefona|telefone|telefonar)\s+(?:pra|para)\s+mim)\b(.{0,80})$/.exec(n))) {
    const quando = quandoLigar(m[1], now);
    if (quando) return { action: { kind: "ligar", quando }, preview: `Ligar para você ${rotuloLigacao(quando, now)}` };
  }
  if (/^(?:cancela|cancele|cancelar|apaga|apague|desmarca|desmarque|remove|remova)\s+(?:a\s+|as\s+|minha\s+|minhas\s+|todas\s+as\s+)*(?:ligacao|ligacoes|chamada|chamadas)\b/.test(n)) {
    return { action: { kind: "cancelarLigacao" }, preview: "Cancelar as ligações agendadas" };
  }
  /* ---- computador (motor local): só PROPÕE; escopo e aprovação ficam no motor e no painel ---- */
  if ((m = /^(?:leia|ler|abra|abrir|mostre|mostrar)\s+(?:o\s+)?arquivo\s+(.{1,200})$/.exec(n))) {
    const c = orig.slice(orig.length - m[1].length).trim().replace(/^["'`]|["'`]$/g, "");
    if (c && !/[\0]/.test(c)) return { action: { kind: "pc", tipo: "ler", caminho: c }, preview: `Ler o arquivo ${c} no seu computador (só dentro das pastas liberadas)` };
  }
  if ((m = /^(?:liste|listar|lista|mostre|mostrar)\s+(?:o\s+conteudo\s+d[ao]\s+|os\s+arquivos\s+d[ao]\s+)?(?:a\s+)?pasta\s+(.{1,200})$/.exec(n))) {
    const c = orig.slice(orig.length - m[1].length).trim().replace(/^["'`]|["'`]$/g, "");
    if (c) return { action: { kind: "pc", tipo: "listar", caminho: c }, preview: `Listar a pasta ${c} no seu computador (só dentro das pastas liberadas)` };
  }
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
  if ((m = /^(?:mostra|mostre|mostrar|ver|abre|abra|abrir|qual (?:e )?(?:a|minha))?\s*(?:a\s+|minha\s+)?agenda(?:\s+(?:de|para|pra)\s+(hoje|amanha|depois de amanha))?\s*\??$/.exec(n))) {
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

  /* ---- Cérebro: ler uma página, aprender um assunto da web, pensar sobre algo ---- */
  if ((m = /^(?:le|leia|ler|aprende|aprenda|estuda|estude)\s+(?:a\s+pagina\s+|o\s+site\s+|o\s+link\s+|a\s+url\s+)?https?:\/\/\S{4,300}$/.exec(n))) {
    const url = /https?:\/\/\S{4,300}$/i.exec(orig)?.[0];
    if (url) return { action: { kind: "cerebro", tipo: "url", texto: url }, preview: "Ler a página e aprender com ela" };
  }
  if ((m = /^(?:aprende|aprenda|pesquisa|pesquise|busca|busque)\s+(?:na|no)\s+(?:web|internet|wikipedia)\s+(?:sobre|por)?\s*(.{3,120})$/.exec(n)) || (m = /^aprend[ae]\s+sobre\s+(.{3,120})$/.exec(n))) {
    const q = orig.slice(n.length - m[1].length).trim();
    return { action: { kind: "cerebro", tipo: "busca", texto: q }, preview: `Buscar “${q.slice(0, 60)}” na web para aprender` };
  }
  if ((m = /^(?:pensa|pense|associa|associe)\s+(?:sobre|em|com)\s+(.{2,120})$/.exec(n))) {
    const q = orig.slice(n.length - m[1].length).trim();
    return { action: { kind: "cerebro", tipo: "pensar", texto: q }, preview: `Pensar sobre “${q.slice(0, 60)}” na memória` };
  }

  /* ---- vídeo por IA: "gere um vídeo de um farol ao amanhecer" ---- */
  if ((m = /^(?:gera|gere|gerar|cria|crie|criar|faz|faca|fazer)\s+(?:um\s+)?(?:video|filme|clipe|animacao)\s+(?:de|do|da|com|sobre)\s+(?:um\s+|uma\s+)?(.{3,400})$/.exec(n))) {
    const prompt = orig.slice(n.length - m[1].length).trim();
    return { action: { kind: "video", prompt }, preview: `Gerar um vídeo de “${prompt.slice(0, 60)}”` };
  }

  /* ---- imagem por IA: "gere uma imagem de um farol ao amanhecer" (antes do estúdio: "gere …" também cria formas) ---- */
  if ((m = /^(?:gera|gere|gerar|cria|crie|criar|faz|faca|fazer|desenha|desenhe|desenhar|pinta|pinte|pintar|ilustra|ilustre|ilustrar)\s+(?:uma?\s+)?(?:imagem|ilustracao|foto|pintura|arte)\s+(?:de|do|da|com)\s+(?:um\s+|uma\s+)?(.{3,400})$/.exec(n))) {
    const prompt = orig.slice(n.length - m[1].length).trim();
    return { action: { kind: "imagem", prompt }, preview: `Gerar uma imagem de “${prompt.slice(0, 60)}”` };
  }

  /* ---- estúdio 3D (antes das tarefas: "crie um cubo" não é uma tarefa) ---- */
  {
    const e = interpretarEstudio(n, orig);
    if (e) return e;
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

  /* ---- ordem a um agente do Império: "Rocky, monte meu treino" / "manda o Prime planejar o concurso" ---- */
  if (
    (m = new RegExp(`^(${NOMES_AGENTES.join("|")})[,:]\\s+(.{3,250})$`).exec(n)) ||
    (m = new RegExp(`^(?:manda|mande|mandar|ordena|ordene|ordenar|pede|pede para|peca|peca para|pedir para)\\s+(?:o\\s+|a\\s+)?(?:agente\\s+)?(${NOMES_AGENTES.join("|")})\\s+(.{3,250})$`).exec(n))
  ) {
    const pedido = orig.slice(orig.length - m[2].length).replace(/[.!]+$/, "");
    const nome = m[1][0].toUpperCase() + m[1].slice(1);
    return { action: { kind: "ordem", agente: m[1], pedido }, preview: `Ordem para ${nome}: ${pedido.slice(0, 80)}` };
  }

  /* ---- agente ---- */
  if ((m = new RegExp(`^(?:fala|falar|chama|chamar|ativa|ative|ativar|quero falar com|passa para|passe para)\\s+(?:com\\s+)?(?:o\\s+|a\\s+)?(?:agente\\s+)?(${NOMES_AGENTES.join("|")})\\s*$`).exec(n))) {
    return { action: { kind: "agente", id: m[1] }, preview: `Chamar o especialista ${m[1][0].toUpperCase()}${m[1].slice(1)}` };
  }

  /* ---- conversa por voz (antes de "modo", porque "modo jarvis" já é o modo Central) ---- */
  if (/^(?:modo\s+(?:de\s+)?(?:voz|conversa(?:\s+por\s+voz)?)|(?:conversa(?:r)?|fala(?:r)?)\s+(?:comigo\s+)?por\s+voz|conversa(?:r)?\s+comigo|ativa(?:r)?\s+(?:o\s+)?(?:modo\s+)?voz|liga(?:r)?\s+(?:o\s+)?(?:modo\s+)?voz)$/.test(n)) {
    return { action: { kind: "jarvis" }, preview: "Abrir a conversa por voz (modo Jarvis)" };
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
