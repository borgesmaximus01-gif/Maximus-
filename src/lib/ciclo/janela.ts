/**
 * Janela do dia dos agentes: 22 h de trabalho e 2 h de descanso dedicadas só a aprender.
 * O descanso começa em `descansoInicio` (minutos desde 00:00 no fuso) e dura `descansoMin`; pode atravessar a meia-noite.
 */
export type JanelaCfg = { fuso: string; descansoInicio: number; descansoMin: number };
export const JANELA_PADRAO: JanelaCfg = { fuso: "America/Sao_Paulo", descansoInicio: 3 * 60, descansoMin: 120 };

/** Data (AAAA-MM-DD) e minuto do dia no fuso pedido. */
export function horaLocal(d: Date, fuso: string): { dia: string; min: number } {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: fuso, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

export type Fase = { fase: "trabalho" | "aprendizado"; dia: string; min: number; /** minutos até a fase mudar */ restanteMin: number };

export function faseDe(d: Date, cfg: JanelaCfg = JANELA_PADRAO): Fase {
  const { dia, min } = horaLocal(d, cfg.fuso);
  const ini = cfg.descansoInicio % 1440;
  const desde = (min - ini + 1440) % 1440; // minutos desde o começo do descanso
  if (desde < cfg.descansoMin) return { fase: "aprendizado", dia, min, restanteMin: cfg.descansoMin - desde };
  return { fase: "trabalho", dia, min, restanteMin: 1440 - desde };
}

export const horasDeTrabalho = (cfg: JanelaCfg = JANELA_PADRAO) => (1440 - cfg.descansoMin) / 60;
