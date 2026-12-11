import { afterEach, describe, expect, it, vi } from "vitest";
import { idValido, lerEstado, promptVideoPermitido } from "@/lib/videoia";
import { interpret } from "@/lib/commands";

describe("vídeo por IA: validações", () => {
  it("identificador só com caracteres seguros", () => {
    for (const ok of ["video_abc123", "vid-1234", "A1b2C3d4"]) expect(idValido(ok)).toBe(true);
    for (const ruim of ["", "abc", "../../etc/passwd", "a/b/c/d", "id?x=1", "id#x", "id com espaço", "a".repeat(101), "vid_%2e%2e", 123, null, undefined]) expect(idValido(ruim)).toBe(false);
  });
  it("traduz estados do provedor; o que for estranho vira 'gerando'", () => {
    expect(lerEstado({ status: "queued" })).toEqual({ estado: "fila", progresso: undefined });
    expect(lerEstado({ status: "in_progress", progress: 42.4 })).toEqual({ estado: "gerando", progresso: 42 });
    expect(lerEstado({ status: "completed" })).toEqual({ estado: "pronto", progresso: 100 });
    expect(lerEstado({ status: "failed" })).toEqual({ estado: "falhou" });
    expect(lerEstado({ status: "???", progress: 999 })).toEqual({ estado: "gerando", progresso: 100 });
    expect(lerEstado(null)).toEqual({ estado: "gerando", progresso: undefined });
  });
  it("filtro mínimo de prompts", () => {
    expect(promptVideoPermitido("um farol ao amanhecer")).toBe(true);
    expect(promptVideoPermitido("criança nua")).toBe(false);
  });
});

describe("comandos de mídia", () => {
  it("gerar vídeo e abrir a aba de mídia", () => {
    expect(interpret("gere um vídeo de um farol ao amanhecer")?.action).toEqual({ kind: "video", prompt: "farol ao amanhecer" });
    expect(interpret("crie um filme sobre o mar")?.action.kind).toBe("video");
    expect(interpret("abra o editor de vídeo")?.action).toEqual({ kind: "openTab", tab: "midia" });
    expect(interpret("abre a mídia")?.action).toEqual({ kind: "openTab", tab: "midia" });
  });
  it("não rouba imagem, estúdio ou conversa", () => {
    expect(interpret("gere uma imagem de um farol")?.action.kind).toBe("imagem");
    expect(interpret("crie um cubo vermelho")?.action.kind).toBe("estAdd");
    expect(interpret("como faço um vídeo viral?")?.action.kind).not.toBe("video");
  });
});

let n = 0;
const ctxReq = (rota: string, init: RequestInit & { headers?: Record<string, string> } = {}) =>
  new Request(`http://localhost${rota}`, { ...init, headers: { origin: "http://localhost", host: "localhost", "x-real-ip": `10.4.0.${++n}`, ...(init.method === "POST" ? { "content-type": "application/json" } : {}), ...init.headers } });
async function load(env: Record<string, string> = {}) {
  vi.resetModules();
  vi.stubEnv("MAXIMUS_TRUST_PROXY", "1");
  vi.stubEnv("AI_GATEWAY_API_KEY", "");
  vi.stubEnv("MAXIMUS_VIDEO_MODEL", "");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  return { rota: await import("@/app/api/video/route"), arq: await import("@/app/api/video/arquivo/route") };
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const OK = { AI_GATEWAY_API_KEY: "chave-secreta", MAXIMUS_VIDEO_MODEL: "prov/video", MAXIMUS_LLM_BASE_URL: "https://llm.example/v1" };
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]), Buffer.alloc(500, 1)]);

describe("/api/video", () => {
  it("sem chave ou modelo: 503 em tudo e ninguém é chamado", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const { rota, arq } = await load();
    expect((await rota.POST(ctxReq("/api/video", { method: "POST", body: JSON.stringify({ prompt: "um farol" }) }))).status).toBe(503);
    expect((await rota.GET(ctxReq("/api/video?id=vid_12345"))).status).toBe(503);
    expect((await arq.GET(ctxReq("/api/video/arquivo?id=vid_12345"))).status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });
  it("cria a tarefa com a chave só no cabeçalho e devolve apenas o id", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ id: "vid_12345", status: "queued", extra: "x" }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    const { rota } = await load(OK);
    const r = await rota.POST(ctxReq("/api/video", { method: "POST", body: JSON.stringify({ prompt: "um farol ao amanhecer", segundos: 8 }) }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ id: "vid_12345" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://llm.example/v1/videos");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer chave-secreta");
    expect(JSON.parse(String(init.body))).toMatchObject({ model: "prov/video", prompt: "um farol ao amanhecer", seconds: "8" });
    expect(String(init.body)).not.toContain("chave-secreta");
  });
  it("id malicioso vindo do provedor é recusado (não entra em URL)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ id: "../../admin" }), { status: 200 })));
    const { rota } = await load(OK);
    expect((await rota.POST(ctxReq("/api/video", { method: "POST", body: JSON.stringify({ prompt: "um farol" }) }))).status).toBe(502);
  });
  it("valida a entrada do POST", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const { rota } = await load(OK);
    const post = (b: unknown, h: Record<string, string> = {}) => rota.POST(ctxReq("/api/video", { method: "POST", body: typeof b === "string" ? b : JSON.stringify(b), headers: h }));
    expect((await post({ prompt: "um farol", extra: 1 })).status).toBe(400);
    expect((await post({ prompt: "ab" })).status).toBe(400);
    expect((await post({ prompt: "x".repeat(401) })).status).toBe(400);
    expect((await post({ prompt: "um farol", segundos: 60 })).status).toBe(400);
    expect((await post({ prompt: "criança nua" })).status).toBe(422);
    expect((await post("{nope")).status).toBe(400);
    expect((await post({ prompt: "um farol" }, { origin: "http://evil.test" })).status).toBe(403);
    expect((await post({ prompt: "um farol" }, { "content-type": "text/plain" })).status).toBe(415);
    expect((await post("x".repeat(5000))).status).toBe(413);
    expect((await rota.PUT()).status).toBe(405);
    expect(f).not.toHaveBeenCalled();
  });
  it("consulta o estado com id validado e traduz o resultado", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ status: "in_progress", progress: 30, segredo: "x" }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    const { rota } = await load(OK);
    const r = await rota.GET(ctxReq("/api/video?id=vid_12345"));
    expect(await r.json()).toEqual({ estado: "gerando", progresso: 30 });
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe("https://llm.example/v1/videos/vid_12345");
    for (const q of ["", "?id=../x", "?id=vid_12345&id=vid_67890", "?id=vid_12345&host=evil", "?id=a%2Fb%2Fcdef"]) expect((await rota.GET(ctxReq(`/api/video${q}`))).status).toBe(400);
    expect((await rota.GET(ctxReq("/api/video?id=vid_12345", { headers: { origin: "http://evil.test" } }))).status).toBe(403);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("entrega o arquivo só se for MP4/WebM de verdade", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(MP4, { status: 200, headers: { "content-type": "text/html" } })));
    let m = await load(OK);
    const r = await m.arq.GET(ctxReq("/api/video/arquivo?id=vid_12345"));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("video/mp4"); // o tipo vem dos bytes, não do provedor
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await r.arrayBuffer()).length).toBe(MP4.length);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html><script>alert(1)</script></html>" + " ".repeat(100), { status: 200, headers: { "content-type": "video/mp4" } })));
    m = await load(OK);
    expect((await m.arq.GET(ctxReq("/api/video/arquivo?id=vid_12345"))).status).toBe(502);
  });
  it("arquivo grande demais é cortado", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(MP4, { status: 200, headers: { "content-length": String(200 * 1024 * 1024) } })));
    const { arq } = await load(OK);
    expect((await arq.GET(ctxReq("/api/video/arquivo?id=vid_12345"))).status).toBe(502);
  });
  it("POST em /arquivo é 405 e a taxa de criação é limitada", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ id: "vid_12345" }), { status: 200 })));
    const { rota, arq } = await load(OK);
    expect((await arq.POST()).status).toBe(405);
    const ip = { "x-real-ip": "10.9.9.7" };
    const codigos: number[] = [];
    for (let i = 0; i < 4; i++) codigos.push((await rota.POST(ctxReq("/api/video", { method: "POST", body: JSON.stringify({ prompt: "um farol" }), headers: ip }))).status);
    expect(codigos.slice(0, 2)).toEqual([200, 200]);
    expect(codigos).toContain(429);
  });
});
