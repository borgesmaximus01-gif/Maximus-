/** Geração de vídeo por IA: validações puras (pedido, identificador de tarefa, estado). */
export const PROMPT_VID_MAX = 400;
export const SEGUNDOS_VALIDOS = [4, 8, 12] as const;
export const VIDEO_IA_MAX_BYTES = 80 * 1024 * 1024;

/** O identificador volta do provedor e entra num caminho de URL: só caracteres seguros e tamanho limitado. */
export const idValido = (id: unknown): id is string => typeof id === "string" && /^[A-Za-z0-9_-]{4,100}$/.test(id);

export type EstadoVideo = { estado: "fila" | "gerando" | "pronto" | "falhou"; progresso?: number };

/** Traduz o estado do provedor (formato de "tarefas de vídeo" da OpenAI) para o nosso. Qualquer coisa estranha vira "gerando". */
export function lerEstado(j: unknown): EstadoVideo {
  const o = (j && typeof j === "object" ? j : {}) as { status?: unknown; progress?: unknown };
  const s = typeof o.status === "string" ? o.status.toLowerCase() : "";
  const progresso = typeof o.progress === "number" && Number.isFinite(o.progress) ? Math.min(100, Math.max(0, Math.round(o.progress))) : undefined;
  if (s === "completed" || s === "succeeded" || s === "done") return { estado: "pronto", progresso: 100 };
  if (s === "failed" || s === "error" || s === "cancelled" || s === "canceled" || s === "expired") return { estado: "falhou" };
  if (s === "queued" || s === "pending") return { estado: "fila", progresso };
  return { estado: "gerando", progresso };
}

const BLOQUEIO = /\b(crian[cç]a|menor de idade|adolescente|menina|menino|infantil)\b[^.]{0,60}\b(nu|nua|pelad[oa]|sexual|er[oó]tic[oa]|porn[oô]?)\b|\b(nu|nua|pelad[oa]|sexual|er[oó]tic[oa]|porn[oô]?)\b[^.]{0,60}\b(crian[cç]a|menor de idade|adolescente|menina|menino|infantil)\b/i;
export const promptVideoPermitido = (p: string) => !BLOQUEIO.test(p);
