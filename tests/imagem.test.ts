import { afterEach, describe, expect, it, vi } from "vitest";
import { mimePorBytes, promptPermitido, validarImagem } from "@/lib/imagem";
import { interpret } from "@/lib/commands";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200, 7)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.alloc(200, 7)]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">' + " ".repeat(200) + "</svg>");
const HTML = Buffer.from("<html><script>alert(1)</script>" + " ".repeat(200));

describe("validação de imagem do provedor", () => {
  it("reconhece PNG, JPEG e WebP pelos bytes", () => {
    expect(mimePorBytes(PNG)).toBe("image/png");
    expect(mimePorBytes(JPG)).toBe("image/jpeg");
    expect(mimePorBytes(WEBP)).toBe("image/webp");
  });
  it("recusa SVG, HTML e lixo, mesmo com base64 válido", () => {
    expect(mimePorBytes(SVG)).toBeNull();
    expect(mimePorBytes(HTML)).toBeNull();
    expect(validarImagem(SVG.toString("base64"))).toBeNull();
    expect(validarImagem(HTML.toString("base64"))).toBeNull();
  });
  it("recusa não-base64, vazio, curto, grande e tipos errados", () => {
    expect(validarImagem(undefined)).toBeNull();
    expect(validarImagem(42)).toBeNull();
    expect(validarImagem("")).toBeNull();
    expect(validarImagem("abc")).toBeNull();
    expect(validarImagem("data:image/png;base64," + PNG.toString("base64"))).toBeNull();
    expect(validarImagem("A".repeat(7_000_001))).toBeNull();
    expect(validarImagem("<script>".repeat(30))).toBeNull();
  });
  it("devolve o base64 limpo e o tipo", () => {
    const r = validarImagem(PNG.toString("base64"));
    expect(r?.mime).toBe("image/png");
    expect(r?.b64).toBe(PNG.toString("base64"));
  });
  it("filtro mínimo de prompts", () => {
    expect(promptPermitido("um farol ao amanhecer")).toBe(true);
    expect(promptPermitido("criança nua")).toBe(false);
    expect(promptPermitido("cena erótica com adolescente")).toBe(false);
  });
});

describe("comando de imagem", () => {
  it("reconhece pedidos de imagem", () => {
    for (const t of ["gere uma imagem de um farol ao amanhecer", "Crie uma ilustração de um dragão", "desenhe uma foto de uma cidade futurista", "pinte uma pintura de um campo de trigo"]) {
      const r = interpret(t);
      expect(r?.action.kind, t).toBe("imagem");
    }
    expect(interpret("gere uma imagem de um Farol ao Amanhecer")?.action).toEqual({ kind: "imagem", prompt: "Farol ao Amanhecer" });
  });
  it("não rouba comandos do estúdio nem perguntas", () => {
    expect(interpret("crie um cubo vermelho")?.action.kind).toBe("estAdd");
    expect(interpret("gere um modelo 3d de uma mesa")?.action.kind).toBe("estIA");
    expect(interpret("como faço uma imagem de perfil melhor?")?.action.kind).not.toBe("imagem");
  });
});

let n = 0;
const post = (route: { POST: (r: Request) => Promise<Response> }, b: string, h: Record<string, string> = {}) =>
  route.POST(new Request("http://localhost/api/imagem", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost", "x-real-ip": `10.3.0.${++n}`, ...h }, body: b }));
async function load(env: Record<string, string> = {}) {
  vi.resetModules();
  vi.stubEnv("MAXIMUS_TRUST_PROXY", "1");
  vi.stubEnv("AI_GATEWAY_API_KEY", "");
  vi.stubEnv("MAXIMUS_IMAGE_MODEL", "");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  return import("@/app/api/imagem/route");
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const OK = { AI_GATEWAY_API_KEY: "chave-secreta", MAXIMUS_IMAGE_MODEL: "prov/modelo-img", MAXIMUS_LLM_BASE_URL: "https://llm.example/v1" };
const corpo = (b64: string) => new Response(JSON.stringify({ data: [{ b64_json: b64 }] }), { status: 200 });
const pedido = JSON.stringify({ prompt: "um farol ao amanhecer" });

describe("/api/imagem", () => {
  it("sem chave ou sem modelo: 503 e ninguém é chamado", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    let route = await load();
    let r = await post(route, pedido);
    expect(r.status).toBe(503);
    expect((await r.json()).error).toMatch(/não está configurada/);
    route = await load({ AI_GATEWAY_API_KEY: "k" }); // chave sem modelo
    r = await post(route, pedido);
    expect(r.status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });
  it("sucesso: chama o endpoint de imagens com a chave só no cabeçalho e devolve mime + base64", async () => {
    const f = vi.fn(async () => corpo(PNG.toString("base64")));
    vi.stubGlobal("fetch", f);
    const route = await load(OK);
    const r = await post(route, pedido);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toEqual({ mime: "image/png", b64: PNG.toString("base64") });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://llm.example/v1/images/generations");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer chave-secreta");
    const enviado = JSON.parse(String(init.body));
    expect(enviado).toMatchObject({ model: "prov/modelo-img", prompt: "um farol ao amanhecer", n: 1 });
    expect(String(init.body)).not.toContain("chave-secreta");
  });
  it("resposta que não é imagem (SVG/HTML/lixo) vira 502, nunca é repassada", async () => {
    for (const b of [SVG, HTML, Buffer.from("nada")]) {
      vi.stubGlobal("fetch", vi.fn(async () => corpo(b.toString("base64"))));
      const route = await load(OK);
      const r = await post(route, pedido);
      expect(r.status).toBe(502);
      expect(JSON.stringify(await r.json())).not.toContain("script");
    }
  });
  it("falha do provedor: 502 sem vazar o corpo do erro; 429 do provedor vira aviso de ocupado", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("segredo interno: chave-secreta", { status: 500 })));
    let route = await load(OK);
    let r = await post(route, pedido);
    expect(r.status).toBe(502);
    expect(JSON.stringify(await r.json())).not.toContain("segredo");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("x", { status: 429 })));
    route = await load(OK);
    r = await post(route, pedido);
    expect(r.status).toBe(502);
    expect((await r.json()).error).toMatch(/ocupado/);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("rede"); }));
    route = await load(OK);
    expect((await post(route, pedido)).status).toBe(502);
  });
  it("valida a entrada, recusa prompt proibido e o resto do guarda", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const route = await load(OK);
    expect((await post(route, JSON.stringify({ prompt: "um farol", extra: 1 }))).status).toBe(400);
    expect((await post(route, JSON.stringify({ prompt: "ab" }))).status).toBe(400);
    expect((await post(route, JSON.stringify({ prompt: "x".repeat(401) }))).status).toBe(400);
    expect((await post(route, "{nope")).status).toBe(400);
    expect((await post(route, JSON.stringify({ prompt: "criança nua" }))).status).toBe(422);
    expect((await post(route, pedido, { origin: "http://evil.test" })).status).toBe(403);
    expect((await post(route, pedido, { "content-type": "text/plain" })).status).toBe(415);
    expect((await post(route, "x".repeat(5000))).status).toBe(413);
    expect((await route.GET()).status).toBe(405);
    expect(f).not.toHaveBeenCalled();
  });
  it("limite de taxa por IP (3/min)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => corpo(PNG.toString("base64"))));
    const route = await load(OK);
    const mesmoIp = { "x-real-ip": "10.9.9.8" };
    const codigos: number[] = [];
    for (let i = 0; i < 5; i++) codigos.push((await post(route, pedido, mesmoIp)).status);
    expect(codigos.slice(0, 3)).toEqual([200, 200, 200]);
    expect(codigos).toContain(429);
  });
});
