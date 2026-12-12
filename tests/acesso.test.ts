import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { COOKIE_SESSAO, DURACAO_SESSAO_S, caminhoAberto, criarSessao, estadoDoPortao, senhaConfere, sessaoValida } from "@/lib/acesso";
import { proxy } from "@/proxy";
import { POST as entrar, GET as estado } from "@/app/api/acesso/route";

const SENHA = "uma-senha-bem-longa-do-dono-2027";
const env = { MAXIMUS_ACESSO: SENHA } as Record<string, string | undefined>;

afterEach(() => vi.unstubAllEnvs());

describe("portão de acesso: estado e senha", () => {
  it("sem a variável fica desligado; senha curta ativa e fecha tudo", () => {
    expect(estadoDoPortao({})).toEqual({ ativo: false, motivo: "desligado" });
    expect(estadoDoPortao({ MAXIMUS_ACESSO: "curta" })).toEqual({ ativo: true, motivo: "senha-curta" });
    expect(estadoDoPortao(env)).toEqual({ ativo: true, motivo: "ativo" });
  });
  it("confere a senha certa e recusa a errada, vazia e a de portão desligado ou curto", async () => {
    expect(await senhaConfere(SENHA, env)).toBe(true);
    expect(await senhaConfere(SENHA + "x", env)).toBe(false);
    expect(await senhaConfere("", env)).toBe(false);
    expect(await senhaConfere("curta", { MAXIMUS_ACESSO: "curta" })).toBe(false);
    expect(await senhaConfere(SENHA, {})).toBe(false);
  });
});

describe("portão de acesso: sessão", () => {
  it("sessão criada vale; adulterada, expirada, de outra época ou de outra senha não", async () => {
    const s = await criarSessao(env, 1_000_000);
    expect(await sessaoValida(s, env, 1_000_000)).toBe(true);
    expect(await sessaoValida(s.slice(0, -2) + "xx", env, 1_000_000)).toBe(false);
    const p = s.split(".");
    expect(await sessaoValida([p[0], String(Number(p[1]) + 99999), p[2], p[3]].join("."), env, 1_000_000)).toBe(false);
    expect(await sessaoValida(s, env, 1_000_000 + (DURACAO_SESSAO_S + 5) * 1000)).toBe(false);
    expect(await sessaoValida(s, { ...env, MAXIMUS_ACESSO_EPOCA: "2" }, 1_000_000)).toBe(false);
    expect(await sessaoValida(s, { MAXIMUS_ACESSO: SENHA + "!" }, 1_000_000)).toBe(false);
    expect(await sessaoValida(undefined, env)).toBe(false);
    expect(await sessaoValida("v1.1.0.x", env)).toBe(false);
    expect(await sessaoValida("x".repeat(500), env)).toBe(false);
  });
  it("só /acesso e /api/acesso ficam abertos", () => {
    expect(caminhoAberto("/acesso")).toBe(true);
    expect(caminhoAberto("/api/acesso")).toBe(true);
    expect(caminhoAberto("/api/chat")).toBe(false);
    expect(caminhoAberto("/acessos")).toBe(false);
    expect(caminhoAberto("/")).toBe(false);
  });
});

describe("portão de acesso: proxy", () => {
  const req = (path: string, cookie?: string) => new NextRequest(`https://maximus.test${path}`, { headers: cookie ? { cookie: `${COOKIE_SESSAO}=${cookie}` } : {} });
  it("desligado: tudo passa (comportamento anterior)", async () => {
    const r = await proxy(req("/api/chat"));
    expect(r.status).toBe(200);
  });
  it("ligado: anônimo recebe 401 nas APIs e redirecionamento nas páginas", async () => {
    vi.stubEnv("MAXIMUS_ACESSO", SENHA);
    const a = await proxy(req("/api/chat"));
    expect(a.status).toBe(401);
    expect(await a.json()).toEqual({ error: "Acesso restrito ao proprietário." });
    const p = await proxy(req("/"));
    expect(p.status).toBe(303);
    expect(new URL(p.headers.get("location")!).pathname).toBe("/acesso");
    expect((await proxy(req("/acesso"))).status).toBe(200);
    expect((await proxy(req("/api/acesso"))).status).toBe(200);
  });
  it("ligado: cookie forjado ou de outra senha não passa; o verdadeiro passa", async () => {
    vi.stubEnv("MAXIMUS_ACESSO", SENHA);
    expect((await proxy(req("/api/agente", "v1.9999999999.0.AAAA"))).status).toBe(401);
    expect((await proxy(req("/api/agente", await criarSessao({ MAXIMUS_ACESSO: "outra-senha-longa-diferente" })))).status).toBe(401);
    expect((await proxy(req("/api/agente", await criarSessao(env)))).status).toBe(200);
  });
});

describe("portão de acesso: rota de entrada", () => {
  const post = (senha: string, tipo: "json" | "form" = "json", headers: Record<string, string> = {}) =>
    new Request("https://maximus.test/api/acesso", {
      method: "POST",
      headers: { host: "maximus.test", origin: "https://maximus.test", "content-type": tipo === "json" ? "application/json" : "application/x-www-form-urlencoded", ...headers },
      body: tipo === "json" ? JSON.stringify({ senha }) : new URLSearchParams({ senha }).toString(),
    });
  it("GET informa só se está ativo", async () => {
    vi.stubEnv("MAXIMUS_ACESSO", SENHA);
    expect(await (await estado()).json()).toEqual({ ativo: true, motivo: "ativo" });
  });
  it("desligado recusa entrar (409)", async () => {
    expect((await entrar(post(SENHA, "json", { "x-forwarded-for": "10.9.9.1" }))).status).toBe(409);
  });
  it("senha certa abre sessão HttpOnly/SameSite=Strict; errada recusa; origem de fora recusa", async () => {
    vi.stubEnv("MAXIMUS_ACESSO", SENHA);
    const ok = await entrar(post(SENHA));
    expect(ok.status).toBe(200);
    const ck = ok.headers.get("set-cookie")!;
    expect(ck).toContain(`${COOKIE_SESSAO}=v1.`);
    expect(ck).toMatch(/HttpOnly/);
    expect(ck).toMatch(/SameSite=Strict/);
    expect((await entrar(post("errada-errada-errada"))).status).toBe(401);
    expect((await entrar(post(SENHA, "json", { origin: "https://evil.test" }))).status).toBe(403);
    const f = await entrar(post(SENHA, "form"));
    expect(f.status).toBe(303);
    expect(new URL(f.headers.get("location")!).pathname).toBe("/");
    const e = await entrar(post("errada", "form"));
    expect(new URL(e.headers.get("location")!).search).toBe("?erro=senha");
  });
  it("senha curta no servidor nunca autentica (503)", async () => {
    vi.stubEnv("MAXIMUS_ACESSO", "curta");
    vi.stubEnv("MAXIMUS_TRUST_PROXY", "1");
    expect((await entrar(post("curta", "json", { "x-real-ip": "203.0.113.50" }))).status).toBe(503);
  });
  it("limita tentativas por IP (força bruta): a sexta em um minuto leva 429", async () => {
    vi.stubEnv("MAXIMUS_ACESSO", SENHA);
    vi.stubEnv("MAXIMUS_TRUST_PROXY", "1");
    const h = { "x-real-ip": "203.0.113.77" };
    const codigos: number[] = [];
    for (let i = 0; i < 6; i++) codigos.push((await entrar(post("errada-errada-errada", "json", h))).status);
    expect(codigos).toEqual([401, 401, 401, 401, 401, 429]);
  });
});
