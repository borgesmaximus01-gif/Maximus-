import { afterEach, describe, expect, it, vi } from "vitest";
import { autorizado, lerPedido } from "@/lib/api/openai";

const CHAVE = "chave-da-api-do-maximus-0123456789";
let ip = 0;
const req = (url: string, init: RequestInit & { auth?: string | null } = {}) => {
  const { auth = `Bearer ${CHAVE}`, ...resto } = init;
  return new Request(`http://localhost${url}`, { ...resto, headers: { "content-type": "application/json", "x-real-ip": `10.7.0.${++ip}`, ...(auth ? { authorization: auth } : {}), ...(resto.headers as Record<string, string> | undefined) } });
};
async function load(env: Record<string, string> = {}) {
  vi.resetModules();
  vi.stubEnv("MAXIMUS_TRUST_PROXY", "1");
  vi.stubEnv("AI_GATEWAY_API_KEY", "");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  return { chat: await import("@/app/api/v1/chat/completions/route"), modelos: await import("@/app/api/v1/models/route"), saude: await import("@/app/api/saude/route") };
}
const json = (corpo: unknown) => new Response(JSON.stringify(corpo), { status: 200, headers: { "content-type": "application/json" } });
const sse = (...ps: string[]) => new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); for (const p of ps) c.enqueue(e.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`)); c.enqueue(e.encode("data: [DONE]\n\n")); c.close(); } }), { status: 200 });
const corpo = (extra: object = {}) => JSON.stringify({ model: "max", messages: [{ role: "user", content: "diga olá" }], ...extra });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("autenticação", () => {
  it("desligada sem MAXIMUS_API_KEY; chave curta não vale; Bearer errado é negado", () => {
    expect(autorizado(`Bearer ${CHAVE}`, {})).toBe("desligada");
    expect(autorizado(`Bearer curta`, { MAXIMUS_API_KEY: "curta" })).toBe("desligada");
    expect(autorizado(`Bearer errada-errada-errada-errada`, { MAXIMUS_API_KEY: CHAVE })).toBe("negada");
    expect(autorizado(null, { MAXIMUS_API_KEY: CHAVE })).toBe("negada");
    expect(autorizado(`Bearer ${CHAVE}`, { MAXIMUS_API_KEY: CHAVE })).toBe("ok");
  });
  it("rotas respondem 503, 401 e 405 no formato de erro da OpenAI", async () => {
    let r = await load();
    let res = await r.chat.POST(req("/api/v1/chat/completions", { method: "POST", body: corpo() }));
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("api_disabled");
    r = await load({ MAXIMUS_API_KEY: CHAVE });
    res = await r.chat.POST(req("/api/v1/chat/completions", { method: "POST", body: corpo(), auth: "Bearer errada-errada-errada-errada" }));
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toBe("Bearer");
    expect((await r.chat.GET()).status).toBe(405);
    expect((await r.modelos.GET(req("/api/v1/models", { auth: null }))).status).toBe(401);
  });
});

describe("validação do pedido", () => {
  const ok = { model: "max", messages: [{ role: "user", content: "oi" }] };
  it("aceita conteúdo em partes de texto e ignora campos conhecidos inofensivos", () => {
    const p = lerPedido({ ...ok, messages: [{ role: "system", content: "seja breve" }, { role: "user", content: [{ type: "text", text: "a" }, { type: "text", text: "b" }] }], temperature: 0.2, user: "x" });
    expect(p.ok && p.mensagens[1].content).toBe("a\nb");
  });
  it("recusa em voz alta o que não suporta (nunca em silêncio)", () => {
    for (const extra of [{ tools: [{}] }, { functions: [{}] }, { response_format: { type: "json_object" } }, { n: 2 }, { logprobs: true }]) {
      const p = lerPedido({ ...ok, ...extra });
      expect(p.ok).toBe(false);
      expect(!p.ok && p.codigo).toBe("unsupported_parameter");
    }
    expect(lerPedido({ ...ok, messages: [{ role: "user", content: [{ type: "image_url", image_url: {} }] }] }).ok).toBe(false);
    expect(lerPedido({ ...ok, messages: [{ role: "tool", content: "x" }] }).ok).toBe(false);
    expect(lerPedido({ ...ok, messages: [{ role: "assistant", content: "x" }] }).ok).toBe(false);
    expect(lerPedido({ model: "max" }).ok).toBe(false);
  });
});

describe("/api/v1/chat/completions", () => {
  it("resposta completa no formato OpenAI, com uso estimado e modelo real nos cabeçalhos", async () => {
    const f = vi.fn(async () => json({ choices: [{ message: { content: "Olá! Tudo bem?" } }] }));
    vi.stubGlobal("fetch", f);
    const r = await load({ MAXIMUS_API_KEY: CHAVE, AI_GATEWAY_API_KEY: "chave-do-gateway-de-teste-123", MAXIMUS_LLM_BASE_URL: "https://llm.example/v1" });
    const res = await r.chat.POST(req("/api/v1/chat/completions", { method: "POST", body: corpo() }));
    expect(res.status).toBe(200);
    const j = (await res.json()) as { object: string; model: string; choices: { message: { role: string; content: string }; finish_reason: string }[]; usage: { total_tokens: number } };
    expect(j.object).toBe("chat.completion");
    expect(j.model).toBe("max");
    expect(j.choices[0]).toMatchObject({ message: { role: "assistant", content: "Olá! Tudo bem?" }, finish_reason: "stop" });
    expect(j.usage.total_tokens).toBeGreaterThan(0);
    expect(res.headers.get("x-maximus-usage")).toBe("estimated");
    expect(res.headers.get("x-maximus-modelo-real")).toBeTruthy();
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("streaming SSE: primeiro papel, pedaços, finish_reason e [DONE]; usa o fluxo real do provedor", async () => {
    vi.stubGlobal("fetch", vi.fn(async (_u: string, i: RequestInit) => { expect(JSON.parse(String(i.body)).stream).toBe(true); return sse("Olá", ", mundo"); }));
    const r = await load({ MAXIMUS_API_KEY: CHAVE, AI_GATEWAY_API_KEY: "chave-do-gateway-de-teste-123", MAXIMUS_LLM_BASE_URL: "https://llm.example/v1" });
    const res = await r.chat.POST(req("/api/v1/chat/completions", { method: "POST", body: corpo({ stream: true, stream_options: { include_usage: true } }) }));
    expect(res.headers.get("content-type")).toMatch(/text\/event-stream/);
    const linhas = (await res.text()).split("\n\n").filter(Boolean);
    expect(linhas[linhas.length - 1]).toBe("data: [DONE]");
    const evs = linhas.slice(0, -1).map((l) => JSON.parse(l.replace(/^data: /, "")) as { object: string; choices: { delta: { role?: string; content?: string }; finish_reason: string | null }[]; usage?: unknown });
    expect(evs[0].choices[0].delta.role).toBe("assistant");
    expect(evs.flatMap((e) => e.choices.map((c) => c.delta.content ?? "")).join("")).toBe("Olá, mundo");
    expect(evs.some((e) => e.choices[0]?.finish_reason === "stop")).toBe(true);
    expect(evs[evs.length - 1].usage).toBeTruthy();
    expect(evs.every((e) => e.object === "chat.completion.chunk")).toBe(true);
  });
  it("modelo desconhecido é 404; sem IA configurada é 503; erro do provedor é 502 sem vazar a chave", async () => {
    let r = await load({ MAXIMUS_API_KEY: CHAVE });
    let res = await r.chat.POST(req("/api/v1/chat/completions", { method: "POST", body: corpo() }));
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("no_model_configured");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
    r = await load({ MAXIMUS_API_KEY: CHAVE, AI_GATEWAY_API_KEY: "chave-do-gateway-de-teste-123", MAXIMUS_LLM_BASE_URL: "https://llm.example/v1" });
    res = await r.chat.POST(req("/api/v1/chat/completions", { method: "POST", body: corpo() }));
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain("chave-do-gateway");
    r = await load({ MAXIMUS_API_KEY: CHAVE, GROQ_API_KEY: "gsk_chave_da_groq_123" });
    res = await r.chat.POST(req("/api/v1/chat/completions", { method: "POST", body: corpo({ model: "inexistente/x" }) }));
    expect(res.status).toBe(404);
  });
  it("limite de taxa por IP", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ choices: [{ message: { content: "ok" } }] })));
    const r = await load({ MAXIMUS_API_KEY: CHAVE, AI_GATEWAY_API_KEY: "chave-do-gateway-de-teste-123", MAXIMUS_LLM_BASE_URL: "https://llm.example/v1", MAXIMUS_RATE_API: "2" });
    const mesmo = { "x-real-ip": "10.99.0.1" };
    const codigos: number[] = [];
    for (let i = 0; i < 4; i++) codigos.push((await r.chat.POST(req("/api/v1/chat/completions", { method: "POST", body: corpo(), headers: mesmo }))).status);
    expect(codigos).toEqual([200, 200, 429, 429]);
  });
  it("lista modelos sem expor chaves", async () => {
    const r = await load({ MAXIMUS_API_KEY: CHAVE, GROQ_API_KEY: "gsk_chave_da_groq_123" });
    const res = await r.modelos.GET(req("/api/v1/models"));
    const txt = await res.text();
    const j = JSON.parse(txt) as { object: string; data: { id: string }[] };
    expect(j.object).toBe("list");
    expect(j.data[0].id).toBe("max");
    expect(j.data.length).toBeGreaterThan(1);
    expect(txt).not.toContain("gsk_chave");
  });
});

describe("/api/saude", () => {
  it("público: só status, versão e commit; nada de detalhe", async () => {
    const r = await load({ VERCEL_GIT_COMMIT_SHA: "abc1234", VERCEL_ENV: "production", MAXIMUS_API_KEY: CHAVE });
    const j = (await (await r.saude.GET(req("/api/saude", { auth: null }))).json()) as Record<string, unknown>;
    expect(j).toMatchObject({ status: "ok", commit: "abc1234", implantacao: "production" });
    expect(j.processo).toBeUndefined();
    expect(j.ia).toBeUndefined();
  });
  it("com a chave: detalhes do processo e da IA; profundo faz chamada real e mede a latência", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ choices: [{ message: { content: "ok" } }] })));
    const r = await load({ MAXIMUS_API_KEY: CHAVE, AI_GATEWAY_API_KEY: "chave-do-gateway-de-teste-123", MAXIMUS_LLM_BASE_URL: "https://llm.example/v1" });
    const j = (await (await r.saude.GET(req("/api/saude?profundo=1"))).json()) as { ia: { configurada: boolean }; processo: { rssMB: number }; modelo: { ok: boolean; ms: number } };
    expect(j.ia.configurada).toBe(true);
    expect(j.processo.rssMB).toBeGreaterThan(0);
    expect(j.modelo.ok).toBe(true);
    expect(j.modelo.ms).toBeGreaterThanOrEqual(0);
  });
  it("modelo fora do ar aparece como falha, sem derrubar o health check", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    const r = await load({ MAXIMUS_API_KEY: CHAVE, AI_GATEWAY_API_KEY: "chave-do-gateway-de-teste-123", MAXIMUS_LLM_BASE_URL: "https://llm.example/v1" });
    const res = await r.saude.GET(req("/api/saude?profundo=1"));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { modelo: { ok: boolean; erro: string } }).modelo).toMatchObject({ ok: false, erro: "provedor respondeu 500" });
  });
});

import { caminhoAberto } from "@/lib/acesso";
describe("portão do dono e a API", () => {
  it("/api/v1 e /api/saude passam do portão (a API tem a própria chave); o resto continua fechado", () => {
    expect(caminhoAberto("/api/v1/chat/completions")).toBe(true);
    expect(caminhoAberto("/api/saude")).toBe(true);
    expect(caminhoAberto("/api/v1x")).toBe(false);
    expect(caminhoAberto("/api/chat/stream")).toBe(false);
    expect(caminhoAberto("/api/agente")).toBe(false);
  });
});
