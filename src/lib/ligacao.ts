import { z } from "./zod";

/**
 * Ligações do MAXIMUS: você pede "me ligue às 7h" e, na hora, o app toca como uma chamada, com tela cheia,
 * toque e vibração. Ao atender, abre a conversa por voz e o MAXIMUS começa falando o seu briefing.
 * Tudo fica no navegador (localStorage). A chamada só toca enquanto o MAXIMUS estiver aberto (aba ou app instalado):
 * telefonar com o app fechado exigiria um servidor com provedor de telefonia ou de notificações push.
 */

const KEY = "maximus.ligacoes.v1";
export const MAX_LIGACOES = 10;
export const MAX_ADIAMENTOS = 3;
export const TOQUE_MS = 45_000; // quanto tempo toca antes de virar chamada perdida

const Ligacao = z.object({ id: z.string().max(40), quando: z.number().int().positive(), adiamentos: z.number().int().min(0).max(MAX_ADIAMENTOS) }).strict();
export type Ligacao = z.infer<typeof Ligacao>;

const uid = () => Math.random().toString(36).slice(2, 10);

export function lerLigacoes(): Ligacao[] {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    if (!raw) return [];
    const j: unknown = JSON.parse(raw);
    if (!Array.isArray(j)) return [];
    return j.flatMap((x) => {
      const r = Ligacao.safeParse(x);
      return r.success ? [r.data] : [];
    }).slice(0, MAX_LIGACOES);
  } catch {
    return [];
  }
}

export function guardarLigacoes(l: Ligacao[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(l.slice(0, MAX_LIGACOES)));
  } catch {}
}

/** Agenda uma ligação. Duas ligações no mesmo minuto viram uma só; passa de 10, a mais antiga sai. */
export function agendarLigacao(lista: Ligacao[], quando: number): Ligacao[] {
  const minuto = Math.floor(quando / 60_000);
  const sem = lista.filter((x) => Math.floor(x.quando / 60_000) !== minuto);
  return [...sem, { id: uid(), quando: Math.round(quando), adiamentos: 0 }].sort((a, b) => a.quando - b.quando).slice(-MAX_LIGACOES);
}

/** A primeira ligação cuja hora já chegou. */
export function ligacaoDevida(lista: Ligacao[], agora: number): Ligacao | undefined {
  return lista.find((x) => x.quando <= agora);
}

export const removerLigacao = (lista: Ligacao[], id: string): Ligacao[] => lista.filter((x) => x.id !== id);

/** Adia a chamada. Depois de {@link MAX_ADIAMENTOS} adiamentos ela é descartada em vez de adiada de novo. */
export function adiarLigacao(lista: Ligacao[], id: string, minutos: number, agora: number): { lista: Ligacao[]; adiou: boolean } {
  const l = lista.find((x) => x.id === id);
  if (!l || l.adiamentos >= MAX_ADIAMENTOS) return { lista: removerLigacao(lista, id), adiou: false };
  const nova = { ...l, quando: agora + Math.max(1, Math.round(minutos)) * 60_000, adiamentos: l.adiamentos + 1 };
  return { lista: [...removerLigacao(lista, id), nova].sort((a, b) => a.quando - b.quando), adiou: true };
}

/** Pede permissão de aviso do sistema (para tocar mesmo com a aba em segundo plano). Chame a partir de um clique ou comando. */
export function pedirPermissaoDeAviso(): void {
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
  } catch {}
}

/** Mostra o aviso de chamada do sistema, se permitido e se a aba não está à frente. */
export function avisarChamada(): Notification | null {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted" || !document.hidden) return null;
    const n = new Notification("MAXIMUS está ligando", { body: "Toque para atender.", tag: "maximus-chamada", requireInteraction: true });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return n;
  } catch {
    return null;
  }
}
