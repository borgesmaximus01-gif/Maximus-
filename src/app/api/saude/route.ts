import { autorizado, erroApi } from "@/lib/api/openai";
import { conselhoDoAmbiente } from "@/lib/conselho";
import { llmConfig, conversarUmaVez } from "@/lib/llmstream";
import { SlidingWindowLimiter, clientIp } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const limite = new SlidingWindowLimiter(Number(process.env.MAXIMUS_RATE_SAUDE) || 60, 60_000, 500);
const confiaProxy = () => process.env.VERCEL === "1" || process.env.MAXIMUS_TRUST_PROXY === "1";
const inicio = Date.now();

/**
 * Health check.
 *  Sem chave: {"status":"ok","versao","commit","implantacao"}: o suficiente para um monitor externo e para provar QUAL versão está no ar.
 *  Com a chave da API (Bearer): inclui IA configurada, memória e tempo no ar; com ?profundo=1 faz uma chamada real e mínima ao modelo e mede a latência.
 * Nunca devolve chaves, nomes de variáveis secretas nem dados de usuário.
 */
export async function GET(req: Request) {
  const l = limite.check(clientIp(req.headers, confiaProxy()));
  if (!l.ok) return erroApi(429, "Muitas requisições.", "rate_limit_error", "rate_limit_exceeded", { "Retry-After": String(l.retryAfterSec) });
  const base = {
    status: "ok" as const,
    versao: process.env.npm_package_version ?? "1.0.0",
    commit: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.MAXIMUS_COMMIT ?? null,
    implantacao: process.env.VERCEL_ENV ?? (process.env.NODE_ENV === "production" ? "producao" : "desenvolvimento"),
    hora: new Date().toISOString(),
  };
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  if (autorizado(req.headers.get("authorization")) !== "ok") return Response.json(base, { headers });
  const c = conselhoDoAmbiente();
  const mem = process.memoryUsage();
  const detalhe: Record<string, unknown> = {
    ...base,
    api: { habilitada: true },
    ia: { configurada: !!c || !!process.env.AI_GATEWAY_API_KEY, vozes: c?.vozes.length ?? 0, juiz: c ? `${c.juiz.p}/${c.juiz.m}` : null },
    processo: { noArMs: Date.now() - inicio, rssMB: Math.round(mem.rss / 1048576), heapMB: Math.round(mem.heapUsed / 1048576), node: process.version },
  };
  if (new URL(req.url).searchParams.get("profundo") === "1") {
    const q = c ? { key: c.juiz.key, cfg: c.juiz.cfg } : process.env.AI_GATEWAY_API_KEY ? { key: process.env.AI_GATEWAY_API_KEY, cfg: llmConfig() } : null;
    if (!q) detalhe.modelo = { ok: false, erro: "nenhuma IA configurada" };
    else {
      const t0 = Date.now();
      try {
        const t = await conversarUmaVez(q.key, [{ role: "user", content: "Responda apenas: ok" }], AbortSignal.timeout(20_000), 8, 200, q.cfg);
        detalhe.modelo = { ok: t.length > 0, ms: Date.now() - t0 };
      } catch (e) {
        detalhe.modelo = { ok: false, ms: Date.now() - t0, erro: (e as { status?: number })?.status ? `provedor respondeu ${(e as { status: number }).status}` : "sem resposta" };
      }
    }
  }
  return Response.json(detalhe, { headers });
}
