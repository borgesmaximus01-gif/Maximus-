import { SlidingWindowLimiter, clientIp } from "@/lib/security";
import { autorizado, erroApi } from "@/lib/api/openai";
import { conselhoDoAmbiente } from "@/lib/conselho";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const limite = new SlidingWindowLimiter(Number(process.env.MAXIMUS_RATE_API) || 30, 60_000, 500);
const confiaProxy = () => process.env.VERCEL === "1" || process.env.MAXIMUS_TRUST_PROXY === "1";

/** Lista os modelos que esta instalação consegue chamar (os do servidor): "max" (o juiz do conselho) e cada voz, como provedor/modelo. Nenhuma chave aparece. */
export async function GET(req: Request) {
  const a = autorizado(req.headers.get("authorization"));
  if (a === "desligada") return erroApi(503, "A API está desligada: defina MAXIMUS_API_KEY no servidor.", "api_disabled", "api_disabled");
  if (a === "negada") return erroApi(401, "Chave de API ausente ou incorreta.", "invalid_request_error", "invalid_api_key", { "WWW-Authenticate": "Bearer" });
  const l = limite.check(clientIp(req.headers, confiaProxy()));
  if (!l.ok) return erroApi(429, "Muitas requisições.", "rate_limit_error", "rate_limit_exceeded", { "Retry-After": String(l.retryAfterSec) });
  const c = conselhoDoAmbiente();
  const data = [{ id: "max", object: "model", created: 0, owned_by: "maximus" }, ...(c?.vozes ?? []).map((v) => ({ id: `${v.p}/${v.m}`, object: "model", created: 0, owned_by: v.p }))];
  return Response.json({ object: "list", data }, { headers: { "Cache-Control": "no-store" } });
}
export const POST = () => erroApi(405, "Método não permitido.", "invalid_request_error", null, { Allow: "GET" });
