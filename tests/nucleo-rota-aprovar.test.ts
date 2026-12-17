import { afterEach, describe, expect, it, vi } from "vitest";

let n = 0;
const post = async (body: unknown, h: Record<string, string> = {}, env: Record<string, string> = {}) => {
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.stubEnv("MAXIMUS_TRUST_PROXY", "1");
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const r = await import("@/app/api/max/aprovar/route");
  return r.POST(new Request("http://localhost/api/max/aprovar", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost", "x-real-ip": `10.7.0.${++n}`, ...h }, body: JSON.stringify(body) }));
};
afterEach(() => vi.unstubAllEnvs());
const ENV = { MAXIMUS_DONO_TOKEN: "dono-token-de-teste-0123456789", MAXIMUS_APROVACAO_SEGREDO: "segredo-de-teste-0123456789" };
const ok = { agente: "elo", acao: "enviar_mensagem", params: { texto: "oi" } };

describe("POST /api/max/aprovar", () => {
  it("sem token do dono: 403; sem configuração no servidor: 403 (falha fechada)", async () => {
    expect((await post(ok, {}, ENV)).status).toBe(403);
    expect((await post(ok, { "x-maximus-dono": ENV.MAXIMUS_DONO_TOKEN }, {})).status).toBe(403);
  });
  it("com o token do dono emite bilhete; ação negada ou desconhecida não", async () => {
    const h = { "x-maximus-dono": ENV.MAXIMUS_DONO_TOKEN };
    const r = await post(ok, h, ENV);
    expect(r.status).toBe(200);
    expect((await r.json()).bilhete).toMatch(/^v1\./);
    expect((await post({ agente: "aux01", acao: "enviar_mensagem", params: {} }, h, ENV)).status).toBe(409);
    expect((await post({ agente: "elo", acao: "apagar_o_mundo", params: {} }, h, ENV)).status).toBe(400);
  });
  it("origem de outro site é recusada", async () => {
    expect((await post(ok, { origin: "http://evil.test", "x-maximus-dono": ENV.MAXIMUS_DONO_TOKEN }, ENV)).status).toBe(403);
  });
});
