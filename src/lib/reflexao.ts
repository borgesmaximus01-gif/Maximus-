import { z } from "./zod";
import type { State } from "./store";

/**
 * Pensar sozinho. Com uma IA ligada e o MAXIMUS aberto, de tempos em tempos ele olha a sua agenda, metas e rotina e escreve uma
 * observação curta, até 3 sugestões concretas e uma pergunta. Sem servidor em segundo plano: só roda enquanto a página está aberta,
 * no máximo uma vez a cada 3 horas, entre 7h e 22h, usando a SUA IA (o mesmo limite do chat). Pode ser desligado.
 */

const t = (min: number, max: number) => z.string().trim().min(min).max(max);
const ReflexaoS = z.object({
  observacao: t(10, 400),
  sugestoes: z.array(z.object({ texto: t(5, 200), porque: t(0, 240).catch("") })).min(1).max(3),
  pergunta: t(0, 200).catch(""),
});
export type Reflexao = z.infer<typeof ReflexaoS> & { quando: number };

const LS_REFLEXOES = "maximus.reflexoes.v1";
const LS_AJUSTE = "maximus.pensar.v1";
export const INTERVALO_MS = 3 * 60 * 60 * 1000;
export const EVENTO_REFLEXAO = "maximus:reflexao";

type Ajuste = { ligado: boolean; ultima: number };
export function lerAjuste(): Ajuste {
  try {
    const j = JSON.parse(localStorage.getItem(LS_AJUSTE) || "null") as Partial<Ajuste> | null;
    return { ligado: j?.ligado !== false, ultima: typeof j?.ultima === "number" && Number.isFinite(j.ultima) ? j.ultima : 0 };
  } catch {
    return { ligado: true, ultima: 0 };
  }
}
export function salvarAjuste(a: Partial<Ajuste>): Ajuste {
  const n = { ...lerAjuste(), ...a };
  try {
    localStorage.setItem(LS_AJUSTE, JSON.stringify(n));
  } catch {
    /* sem armazenamento */
  }
  return n;
}

export function lerReflexoes(): Reflexao[] {
  try {
    const j: unknown = JSON.parse(localStorage.getItem(LS_REFLEXOES) || "[]");
    if (!Array.isArray(j)) return [];
    return j
      .map((x) => {
        const p = ReflexaoS.safeParse(x);
        const q = (x as { quando?: unknown })?.quando;
        return p.success && typeof q === "number" ? { ...p.data, quando: q } : null;
      })
      .filter((x): x is Reflexao => x !== null)
      .slice(0, 12);
  } catch {
    return [];
  }
}
export function guardarReflexao(r: Reflexao) {
  try {
    localStorage.setItem(LS_REFLEXOES, JSON.stringify([r, ...lerReflexoes()].slice(0, 12)));
    window.dispatchEvent(new Event(EVENTO_REFLEXAO));
  } catch {
    /* sem armazenamento */
  }
}

/** Já passou tempo suficiente, é horário de gente acordada e a pessoa não desligou? */
export function deveRefletir(agora: Date, ajuste: Ajuste, temIA: boolean): boolean {
  if (!temIA || !ajuste.ligado) return false;
  const h = agora.getHours();
  if (h < 7 || h >= 22) return false;
  return agora.getTime() - ajuste.ultima >= INTERVALO_MS;
}

/** Resumo curto e objetivo do que o MAXIMUS sabe, para o modelo pensar em cima (nada além do que já está no aparelho). */
export function contextoDe(s: State, hojeIso: string, agoraMin: number): string {
  const L: string[] = [];
  const hh = String(Math.floor(agoraMin / 60)).padStart(2, "0");
  L.push(`Hoje: ${hojeIso}, ${hh}:${String(agoraMin % 60).padStart(2, "0")}.`);
  if (s.profile.nome) L.push(`Nome: ${s.profile.nome}.`);
  if (s.profile.objetivo) L.push(`Objetivo declarado: ${s.profile.objetivo.slice(0, 120)}.`);
  const metas = s.goals.filter((g) => !g.feito).slice(0, 6).map((g) => `${g.texto} (${g.area})`);
  L.push(metas.length ? `Metas em andamento: ${metas.join("; ")}.` : "Sem metas cadastradas.");
  const pend = s.tarefas.filter((x) => !x.feito).sort((a, b) => (a.data + (a.hora ?? "")).localeCompare(b.data + (b.hora ?? "")));
  const atras = pend.filter((x) => x.data < hojeIso);
  const hoje = pend.filter((x) => x.data === hojeIso);
  const prox = pend.filter((x) => x.data > hojeIso).slice(0, 4);
  const fmt = (x: (typeof pend)[number]) => `${x.texto}${x.hora ? ` às ${x.hora}` : ""}${x.data !== hojeIso ? ` (${x.data})` : ""}`;
  if (atras.length) L.push(`Atrasadas: ${atras.slice(0, 5).map(fmt).join("; ")}.`);
  L.push(hoje.length ? `Para hoje: ${hoje.slice(0, 6).map(fmt).join("; ")}.` : "Nada marcado para hoje.");
  if (prox.length) L.push(`Próximas: ${prox.map(fmt).join("; ")}.`);
  const dias = Object.keys(s.history).sort().slice(-7);
  const feitas = dias.map((d) => s.history[d]?.length ?? 0);
  if (dias.length) L.push(`Missões concluídas nos últimos dias registrados: ${feitas.join(", ")}.`);
  const roda = Object.entries(s.roda).sort((a, b) => a[1] - b[1]).slice(0, 2).map(([k, v]) => `${k} ${v}/10`);
  if (roda.length) L.push(`Áreas mais baixas na Roda da Vida: ${roda.join(", ")}.`);
  const aulas = Object.entries(s.aulas).length;
  if (aulas) L.push(`Aulas concluídas: ${aulas}.`);
  return L.join("\n").slice(0, 1800);
}

/** Lê a resposta do modelo (às vezes cercada de crases ou comentário). `null` se não servir. */
export function reflexaoDeJson(texto: string, quando = Date.now()): Reflexao | null {
  const i = texto.indexOf("{");
  const f = texto.lastIndexOf("}");
  if (i < 0 || f <= i) return null;
  try {
    const p = ReflexaoS.safeParse(JSON.parse(texto.slice(i, f + 1)));
    return p.success ? { ...p.data, quando } : null;
  } catch {
    return null;
  }
}

/** Pede a reflexão à IA do usuário. Lança erro com mensagem legível se não der. */
export async function refletir(s: State, hojeIso: string, agoraMin: number, sinal?: AbortSignal): Promise<Reflexao> {
  const { cabecalhosIA, temIA } = await import("./conselho");
  if (!temIA()) throw new Error("Ligue uma IA para o MAXIMUS pensar sozinho.");
  const res = await fetch("/api/fabrica", { method: "POST", signal: sinal, headers: { "Content-Type": "application/json", ...cabecalhosIA() }, body: JSON.stringify({ tarefa: "reflexao", dados: { contexto: contextoDe(s, hojeIso, agoraMin) } }) });
  const j: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new Error(typeof (j as { error?: unknown })?.error === "string" ? (j as { error: string }).error : "A IA não respondeu agora.");
  const r = typeof (j as { texto?: unknown })?.texto === "string" ? reflexaoDeJson((j as { texto: string }).texto) : null;
  if (!r) throw new Error("A IA respondeu fora do formato. Tente de novo.");
  return r;
}
