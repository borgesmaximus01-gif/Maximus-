import { z } from "./zod";
import { conflitos as conflitosTarefas, atrasadas, doDia, PRIO_NOME, dataBR, toMin, fmtMin } from "./agenda";
import type { State } from "./store";
import type { Email, Evento } from "./googleDados";
import type { Manchete } from "./noticias";
import { paraFala } from "./fala";

/**
 * Morning Digest: o briefing do dia. Junta tarefas e prioridades do app, compromissos do Google Calendar, e-mails importantes do Gmail
 * (só leitura) e manchetes, e aponta conflitos de agenda (entre tarefas, entre compromissos e entre os dois).
 * Tudo vem de fontes reais já conectadas; seção sem fonte conectada aparece como "não conectado", nunca inventada.
 * "Importante" no Gmail é estimado por palavras (prazo, urgente, fatura, vence, reunião…): é uma heurística, e o texto avisa.
 */
export const ConfigDigest = z.object({ hora: z.string().regex(/^\d{2}:\d{2}$/), agenda: z.boolean(), gmail: z.boolean(), noticias: z.boolean(), tarefas: z.boolean(), maxNoticias: z.number().int().min(1).max(10), maxEmails: z.number().int().min(1).max(10), audio: z.boolean() }).strict();
export type ConfigDigest = z.infer<typeof ConfigDigest>;
export const CONFIG_PADRAO: ConfigDigest = { hora: "07:00", agenda: true, gmail: true, noticias: true, tarefas: true, maxNoticias: 5, maxEmails: 5, audio: true };
export const CHAVE_DIGEST = "maximus.digest.config.v1";
export const CHAVE_ULTIMO = "maximus.digest.ultimo.v1";

export function lerConfig(a: Pick<Storage, "getItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage): ConfigDigest {
  try {
    const p = ConfigDigest.safeParse(JSON.parse(a?.getItem(CHAVE_DIGEST) ?? "null"));
    return p.success ? p.data : CONFIG_PADRAO;
  } catch {
    return CONFIG_PADRAO;
  }
}
export function gravarConfig(c: ConfigDigest, a: Pick<Storage, "setItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage): boolean {
  const p = ConfigDigest.safeParse(c);
  if (!p.success || !a) return false;
  try { a.setItem(CHAVE_DIGEST, JSON.stringify(p.data)); return true; } catch { return false; }
}

export type Fontes = { eventos?: Evento[]; emails?: Email[]; noticias?: Manchete[] };
export type Conflito = { a: string; b: string; quando: string; entre: "tarefas" | "compromissos" | "tarefa e compromisso" };
export type Digest = {
  data: string;
  titulo: string;
  secoes: { id: "agenda" | "tarefas" | "gmail" | "noticias" | "conflitos" | "atrasadas"; titulo: string; linhas: string[]; fonte: "conectada" | "nao_conectada" | "desligada" }[];
  conflitos: Conflito[];
  markdown: string;
  falado: string;
};

const IMPORTANTE = /\b(urgente|prazo|vence|vencimento|fatura|boleto|cobran[cç]a|pagamento|reuni[aã]o|convite|entrevista|contrato|confirmar|confirma[cç][aã]o|importante|atraso|renova[cç][aã]o|inscri[cç][aã]o)\b/i;
const RUIDO = /\b(newsletter|promo[cç][aã]o|oferta|desconto|unsubscribe|descadastr|no-?reply|noreply|marketing)\b/i;
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
export const emailImportante = (e: Email) => !RUIDO.test(norm(`${e.de} ${e.assunto}`)) && IMPORTANTE.test(norm(`${e.assunto} ${e.trecho}`));

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** Início e fim, em minutos do dia, de um compromisso do Google que cai em `dia` (ISO). Evento de dia inteiro devolve null. */
function janela(e: Evento, dia: string): [number, number, string] | null {
  if (!/T\d\d:\d\d/.test(e.inicio)) return null;
  const ini = new Date(e.inicio);
  if (Number.isNaN(ini.getTime()) || iso(ini) !== dia) return null;
  const fim = /T\d\d:\d\d/.test(e.fim) ? new Date(e.fim) : new Date(ini.getTime() + 30 * 6e4);
  const a = ini.getHours() * 60 + ini.getMinutes();
  const b = Math.min(24 * 60, a + Math.max(5, Math.round((fim.getTime() - ini.getTime()) / 6e4)));
  return [a, b, e.titulo];
}

export function acharConflitos(s: State, dia: string, eventos: Evento[] = []): Conflito[] {
  const out: Conflito[] = conflitosTarefas(s, dia).map(([a, b]) => ({ a: a.texto, b: b.texto, quando: `${a.hora}–${b.hora}`, entre: "tarefas" as const }));
  const ev = eventos.map((e) => janela(e, dia)).filter((x): x is [number, number, string] => !!x);
  for (let i = 0; i < ev.length; i++) for (let j = i + 1; j < ev.length; j++) if (ev[i][0] < ev[j][1] && ev[j][0] < ev[i][1]) out.push({ a: ev[i][2], b: ev[j][2], quando: `${fmtMin(Math.max(ev[i][0], ev[j][0]))}`, entre: "compromissos" });
  for (const t of doDia(s, dia).filter((x) => x.hora && !x.feito)) {
    const a0 = toMin(t.hora!), a1 = a0 + (t.dur ?? 30);
    for (const e of ev) if (a0 < e[1] && e[0] < a1) out.push({ a: t.texto, b: e[2], quando: fmtMin(Math.max(a0, e[0])), entre: "tarefa e compromisso" });
  }
  return out;
}

export function montarDigest(o: { agora: Date; state: State; config?: ConfigDigest; fontes?: Fontes; nome?: string }): Digest {
  const cfg = o.config ?? CONFIG_PADRAO;
  const dia = iso(o.agora);
  const f = o.fontes ?? {};
  const secoes: Digest["secoes"] = [];
  const hoje = doDia(o.state, dia);

  if (cfg.agenda) {
    const evs = (f.eventos ?? []).filter((e) => janela(e, dia) || (!/T\d\d:\d\d/.test(e.inicio) && e.inicio.slice(0, 10) === dia));
    secoes.push({ id: "agenda", titulo: "Compromissos de hoje (Google Calendar)", fonte: f.eventos ? "conectada" : "nao_conectada", linhas: f.eventos ? (evs.length ? evs.map((e) => `${/T\d\d:\d\d/.test(e.inicio) ? fmtMin(janela(e, dia)![0]) : "dia todo"} · ${e.titulo}${e.local ? ` (${e.local})` : ""}`) : ["Nenhum compromisso hoje."]) : ["Google Calendar não conectado (Conexões → Minhas coisas)."] });
  } else secoes.push({ id: "agenda", titulo: "Compromissos de hoje (Google Calendar)", fonte: "desligada", linhas: [] });

  if (cfg.tarefas) {
    const abertas = hoje.filter((t) => !t.feito).sort((a, b) => a.prio - b.prio || (a.hora ?? "99").localeCompare(b.hora ?? "99"));
    secoes.push({ id: "tarefas", titulo: "Tarefas e prioridades", fonte: "conectada", linhas: abertas.length ? abertas.map((t) => `${t.hora ?? "sem hora"} · ${t.texto} (prioridade ${PRIO_NOME[t.prio]})`) : ["Nada pendente para hoje."] });
    const at = atrasadas(o.state, dia);
    if (at.length) secoes.push({ id: "atrasadas", titulo: "Atrasadas", fonte: "conectada", linhas: at.slice(0, 8).map((t) => `${t.texto} (era para ${dataBR(t.data)})`) });
  }

  if (cfg.gmail) {
    const imp = (f.emails ?? []).filter(emailImportante).slice(0, cfg.maxEmails);
    secoes.push({ id: "gmail", titulo: "E-mails que parecem importantes (Gmail, estimado por palavras)", fonte: f.emails ? "conectada" : "nao_conectada", linhas: f.emails ? (imp.length ? imp.map((e) => `${e.de.replace(/<.*>/, "").trim()} — ${e.assunto}`) : [`Nenhum dos ${f.emails.length} e-mails recentes parece urgente.`]) : ["Gmail não conectado (Conexões → Minhas coisas)."] });
  } else secoes.push({ id: "gmail", titulo: "E-mails", fonte: "desligada", linhas: [] });

  if (cfg.noticias) {
    const n = (f.noticias ?? []).slice(0, cfg.maxNoticias);
    secoes.push({ id: "noticias", titulo: "Notícias", fonte: f.noticias ? "conectada" : "nao_conectada", linhas: f.noticias ? (n.length ? n.map((m) => `${m.titulo} (${m.fonte})`) : ["Sem manchetes agora."]) : ["Notícias indisponíveis agora."] });
  } else secoes.push({ id: "noticias", titulo: "Notícias", fonte: "desligada", linhas: [] });

  const confl = acharConflitos(o.state, dia, f.eventos ?? []);
  secoes.push({ id: "conflitos", titulo: "Conflitos de agenda", fonte: "conectada", linhas: confl.length ? confl.map((c) => `${c.a} × ${c.b} às ${c.quando} (${c.entre})`) : ["Sem conflitos hoje."] });

  const titulo = `Briefing de ${dataBR(dia)}${o.nome ? `, ${o.nome}` : ""}`;
  const vis = secoes.filter((s) => s.fonte !== "desligada");
  const markdown = [`# ${titulo}`, ...vis.map((s) => `## ${s.titulo}\n${s.linhas.map((l) => `- ${l}`).join("\n")}`)].join("\n\n");
  const falado = paraFala([`${titulo}.`, ...vis.filter((s) => s.fonte === "conectada").map((s) => `${s.titulo.replace(/\s*\(.*\)/, "")}: ${s.linhas.join(". ")}.`)].join(" "), 1200);
  return { data: dia, titulo, secoes, conflitos: confl, markdown, falado };
}

export function gravarUltimo(d: Digest, a: Pick<Storage, "setItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage): boolean { try { a?.setItem(CHAVE_ULTIMO, JSON.stringify({ ...d, geradoEm: Date.now() })); return !!a; } catch { return false; } }
export function lerUltimo(a: Pick<Storage, "getItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage): (Digest & { geradoEm: number }) | null {
  try { const x = JSON.parse(a?.getItem(CHAVE_ULTIMO) ?? "null"); return x && typeof x.markdown === "string" ? x : null; } catch { return null; }
}
