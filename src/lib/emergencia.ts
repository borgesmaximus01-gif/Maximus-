/**
 * Botão de emergência (Estatuto §62, achado S-04). Neste aparelho: (1) trava toda ordem e chamada de agente, (2) apaga as credenciais das integrações
 * guardadas no navegador (Spotify, Google, YouTube, ponte do PC; o cofre cifrado fica) e (3) encerra a sessão do portão de acesso.
 * A trava só sai quando o dono libera de propósito. Limite honesto: vale para ESTE navegador; revogar as sessões de todos os aparelhos é trocar
 * `MAXIMUS_ACESSO` (ou `MAXIMUS_ACESSO_EPOCA`) na Vercel, e pausar o ciclo autônomo é `CICLO_PAUSADO=1` no GitHub.
 */
const CHAVE = "maximus.emergencia.v1";
export const EVENTO_EMERGENCIA = "maximus:emergencia";

export type EstadoEmergencia = { ativa: boolean; desde?: number };

export function emergenciaAtiva(): boolean {
  return lerEmergencia().ativa;
}

export function lerEmergencia(): EstadoEmergencia {
  if (typeof localStorage === "undefined") return { ativa: false };
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as { desde?: unknown } | null;
    return v && typeof v.desde === "number" ? { ativa: true, desde: v.desde } : { ativa: false };
  } catch {
    return { ativa: false };
  }
}

export type DepsEmergencia = {
  agora?: () => number;
  /** apaga as credenciais das integrações deste navegador */
  limparConexoes: () => void;
  /** encerra a sessão do portão neste aparelho */
  encerrarSessao: () => Promise<unknown>;
};

export async function acionarEmergencia(d: DepsEmergencia): Promise<{ sessaoEncerrada: boolean }> {
  localStorage.setItem(CHAVE, JSON.stringify({ desde: (d.agora ?? Date.now)() }));
  d.limparConexoes();
  let sessaoEncerrada = false;
  try {
    await d.encerrarSessao();
    sessaoEncerrada = true;
  } catch {
    /* sem rede ou portão desligado: a trava local já está valendo */
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENTO_EMERGENCIA));
  return { sessaoEncerrada };
}

export function liberarEmergencia() {
  localStorage.removeItem(CHAVE);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENTO_EMERGENCIA));
}

export class EmergenciaAtiva extends Error {
  constructor() {
    super("emergência acionada: agentes travados até você liberar");
  }
}
