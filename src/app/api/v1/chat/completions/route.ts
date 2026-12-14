import { SlidingWindowLimiter, clientIp } from "@/lib/security";
import { autorizado, erroApi, lerPedido, novoId, pedacoSse, respostaCompleta, uso, usoSse } from "@/lib/api/openai";
import { conselhoDoAmbiente } from "@/lib/conselho";
import { llmConfig, conversarEmFluxo, conversarUmaVez } from "@/lib/llmstream";
import { avisoDoErro } from "@/lib/cerebroia";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const limite = new SlidingWindowLimiter(Number(process.env.MAXIMUS_RATE_API) || 30, 60_000, 500);
const global = new SlidingWindowLimiter((Number(process.env.MAXIMUS_RATE_API) || 30) * 4, 60_000, 4);
const confiaProxy = () => process.env.VERCEL === "1" || process.env.MAXIMUS_TRUST_PROXY === "1";
const MAX_BYTES = 400_000;

/** Quem responde: "max" (o juiz do conselho do servidor) ou "provedor/modelo" de uma voz do conselho. Só chaves do servidor; nada vem do cliente. */
function escolher(modelo: string) {
  const c = conselhoDoAmbiente();
  if (c) {
    const v = modelo === "max" || modelo === "auto" ? c.juiz : c.vozes.find((x) => `${x.p}/${x.m}` === modelo);
    if (v) return { key: v.key, cfg: v.cfg, nome: modelo === "auto" ? "max" : modelo, mostrado: `${v.p}/${v.m}` };
    return "desconhecido" as const;
  }
  const env = process.env.AI_GATEWAY_API_KEY;
  if (env && (modelo === "max" || modelo === "auto")) return { key: env, cfg: llmConfig(), nome: "max", mostrado: llmConfig().model };
  return null;
}

export async function POST(req: Request) {
  const a = autorizado(req.headers.get("authorization"));
  if (a === "desligada") return erroApi(503, "A API está desligada: defina MAXIMUS_API_KEY no servidor.", "api_disabled", "api_disabled");
  if (a === "negada") return erroApi(401, "Chave de API ausente ou incorreta.", "invalid_request_error", "invalid_api_key", { "WWW-Authenticate": "Bearer" });
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return erroApi(415, "Use application/json.", "invalid_request_error");
  const g = global.check("all");
  const l = limite.check(clientIp(req.headers, confiaProxy()));
  if (!g.ok || !l.ok) return erroApi(429, "Muitas requisições.", "rate_limit_error", "rate_limit_exceeded", { "Retry-After": String(Math.max(g.retryAfterSec, l.retryAfterSec)) });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) return erroApi(413, "Pedido grande demais.", "invalid_request_error", "request_too_large");
  let bruto: unknown;
  try {
    const t = await req.text();
    if (t.length > MAX_BYTES) return erroApi(413, "Pedido grande demais.", "invalid_request_error", "request_too_large");
    bruto = JSON.parse(t);
  } catch { return erroApi(400, "JSON inválido.", "invalid_request_error"); }
  const p = lerPedido(bruto);
  if (!p.ok) return erroApi(p.status, p.mensagem, "invalid_request_error", p.codigo);
  const q = escolher(p.modelo);
  if (q === "desconhecido") return erroApi(404, `O modelo «${p.modelo}» não existe aqui. Veja /api/v1/models.`, "invalid_request_error", "model_not_found");
  if (!q) return erroApi(503, "Nenhuma IA está configurada no servidor (defina uma chave grátis de provedor).", "service_unavailable", "no_model_configured");

  const id = novoId();
  const criado = Math.floor(Date.now() / 1000);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 110_000);
  const cab = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Maximus-Modelo-Real": q.mostrado, "X-Maximus-Usage": "estimated" };

  if (!p.stream) {
    try {
      const texto = await conversarUmaVez(q.key, p.mensagens, ctrl.signal, p.maxTokens, 12_000, q.cfg);
      if (!texto) return erroApi(502, "O modelo respondeu vazio.", "api_error", "empty_response");
      return Response.json(respostaCompleta(id, q.nome, criado, texto, uso(p.mensagens, texto)), { headers: cab });
    } catch (e) {
      return erroApi(502, avisoDoErro(e), "api_error", "upstream_error");
    } finally { clearTimeout(timer); }
  }
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    cancel() { ctrl.abort(); },
    async start(c) {
      const envia = (s: string) => { try { c.enqueue(enc.encode(s)); } catch { /* cliente saiu */ } };
      let texto = "";
      try {
        envia(pedacoSse(id, q.nome, criado, { role: "assistant", content: "" }));
        for await (const pe of conversarEmFluxo(q.key, p.mensagens, ctrl.signal, p.maxTokens, q.cfg)) {
          if (pe.k !== "d") continue; // o raciocínio interno do modelo não sai pela API
          texto += pe.s;
          envia(pedacoSse(id, q.nome, criado, { content: pe.s }));
        }
        envia(pedacoSse(id, q.nome, criado, {}, "stop"));
        if (p.usoNoFim) envia(usoSse(id, q.nome, criado, uso(p.mensagens, texto)));
        envia("data: [DONE]\n\n");
      } catch (e) {
        // erro no meio do fluxo: formato de erro da OpenAI, e fecha
        envia(`data: ${JSON.stringify({ error: { message: avisoDoErro(e), type: "api_error", code: "upstream_error" } })}\n\n`);
      } finally {
        clearTimeout(timer);
        try { c.close(); } catch { /* já fechado */ }
      }
    },
  });
  return new Response(stream, { headers: { ...cab, "Content-Type": "text/event-stream; charset=utf-8", Connection: "keep-alive" } });
}
export const GET = () => erroApi(405, "Método não permitido.", "invalid_request_error", null, { Allow: "POST" });
