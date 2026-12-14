import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "../zod";
import { estimarTokens } from "../telemetria/telemetria";

/**
 * API compatível com a da OpenAI (subconjunto honesto): /api/v1/models e /api/v1/chat/completions, com streaming SSE.
 * Fica DESLIGADA até o dono definir MAXIMUS_API_KEY (24+ caracteres); a autenticação é por "Authorization: Bearer".
 * Não suportado (e recusado com 400, em vez de ignorado em silêncio): tools/functions, n > 1, imagens, áudio, logprobs, json_schema.
 * Sem estado: como na OpenAI, quem chama manda o histórico a cada pedido. O uso (usage) é ESTIMADO.
 */
export function chaveDaApi(env: Record<string, string | undefined> = process.env): string | null {
  const k = env.MAXIMUS_API_KEY?.trim();
  return k && k.length >= 24 ? k : null;
}
const h = (s: string) => createHash("sha256").update(s).digest();
export function autorizado(cabecalho: string | null, env: Record<string, string | undefined> = process.env): "ok" | "desligada" | "negada" {
  const k = chaveDaApi(env);
  if (!k) return "desligada";
  const m = /^Bearer\s+(\S{1,300})$/i.exec(cabecalho ?? "");
  return m && timingSafeEqual(h(m[1]), h(k)) ? "ok" : "negada";
}

export function erroApi(status: number, message: string, type: string, code: string | null = null, extra?: HeadersInit) {
  return Response.json({ error: { message, type, param: null, code } }, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra } });
}

const Parte = z.object({ type: z.literal("text"), text: z.string() }).passthrough();
const Mensagem = z.object({ role: z.enum(["system", "user", "assistant"]), content: z.union([z.string(), z.array(Parte).min(1).max(20)]), name: z.string().max(64).optional() }).passthrough();
export const PedidoChat = z.object({
  model: z.string().min(1).max(120),
  messages: z.array(Mensagem).min(1).max(40),
  stream: z.boolean().optional(),
  stream_options: z.object({ include_usage: z.boolean().optional() }).passthrough().optional(),
  max_tokens: z.number().int().min(1).max(4000).optional(),
  max_completion_tokens: z.number().int().min(1).max(4000).optional(),
  temperature: z.number().min(0).max(2).optional(),
  top_p: z.number().min(0).max(1).optional(),
  n: z.number().int().optional(),
  user: z.string().max(200).optional(),
  stop: z.unknown().optional(),
}).passthrough();
const NAO_SUPORTADOS = ["tools", "tool_choice", "functions", "function_call", "logprobs", "top_logprobs", "audio", "modalities", "response_format", "parallel_tool_calls", "logit_bias", "prediction"];

export type Msg = { role: "system" | "user" | "assistant"; content: string };
export function lerPedido(x: unknown): { ok: true; modelo: string; mensagens: Msg[]; stream: boolean; usoNoFim: boolean; maxTokens: number } | { ok: false; status: number; mensagem: string; codigo: string } {
  const p = PedidoChat.safeParse(x);
  if (!p.success) return { ok: false, status: 400, mensagem: `Pedido inválido: ${p.error.issues[0]?.path.join(".") || "corpo"}.`, codigo: "invalid_request_error" };
  const d = p.data as Record<string, unknown> & z.infer<typeof PedidoChat>;
  for (const k of NAO_SUPORTADOS) if (d[k] !== undefined && d[k] !== null) return { ok: false, status: 400, mensagem: `O parâmetro «${k}» não é suportado por esta API.`, codigo: "unsupported_parameter" };
  if (d.n !== undefined && d.n !== 1) return { ok: false, status: 400, mensagem: "Só n = 1 é suportado.", codigo: "unsupported_parameter" };
  const mensagens: Msg[] = [];
  for (const m of d.messages) {
    if (typeof m.content !== "string" && m.content.some((c) => c.type !== "text")) return { ok: false, status: 400, mensagem: "Só conteúdo de texto é suportado.", codigo: "unsupported_parameter" };
    mensagens.push({ role: m.role, content: typeof m.content === "string" ? m.content : m.content.map((c) => c.text).join("\n") });
  }
  if (mensagens.reduce((a, m) => a + m.content.length, 0) > 60_000) return { ok: false, status: 413, mensagem: "Conversa grande demais (máximo 60 mil caracteres).", codigo: "context_length_exceeded" };
  if (!mensagens.some((m) => m.role === "user")) return { ok: false, status: 400, mensagem: "Preciso de ao menos uma mensagem do usuário.", codigo: "invalid_request_error" };
  return { ok: true, modelo: d.model, mensagens, stream: d.stream === true, usoNoFim: d.stream_options?.include_usage === true, maxTokens: d.max_completion_tokens ?? d.max_tokens ?? 1200 };
}

export const uso = (mensagens: Msg[], saida: string) => {
  const p = mensagens.reduce((a, m) => a + estimarTokens(m.content) + 4, 0);
  const c = estimarTokens(saida);
  return { prompt_tokens: p, completion_tokens: c, total_tokens: p + c };
};
export const novoId = () => `chatcmpl-${crypto.randomUUID().replace(/-/g, "").slice(0, 24)}`;
const base = (id: string, model: string, created: number) => ({ id, object: "chat.completion.chunk", created, model, system_fingerprint: null });
export const pedacoSse = (id: string, model: string, created: number, delta: Record<string, unknown>, fim: "stop" | "length" | null = null) =>
  `data: ${JSON.stringify({ ...base(id, model, created), choices: [{ index: 0, delta, logprobs: null, finish_reason: fim }] })}\n\n`;
export const usoSse = (id: string, model: string, created: number, u: ReturnType<typeof uso>) => `data: ${JSON.stringify({ ...base(id, model, created), choices: [], usage: u })}\n\n`;
export const respostaCompleta = (id: string, model: string, created: number, texto: string, u: ReturnType<typeof uso>, fim: "stop" | "length" = "stop") => ({
  id, object: "chat.completion", created, model, system_fingerprint: null,
  choices: [{ index: 0, message: { role: "assistant", content: texto, refusal: null }, logprobs: null, finish_reason: fim }], usage: u,
});
