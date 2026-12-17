import { afterEach, describe, expect, it, vi } from "vitest";
import { COOKIE, caminhoLivre, criarSessao, modo, sessaoValida, tokenConfere } from "@/lib/acesso";
import { POST } from "@/app/api/acesso/route";

const SEG = "s".repeat(32), TOK = "t".repeat(24);
afterEach(() => vi.unstubAllEnvs());
const post = (corpo: unknown, ip = "1.1.1.1") => POST(new Request("http://x.test/api/acesso", { method: "POST", headers: { "content-type": "application/json", host: "x.test", origin: "http://x.test", "x-forwarded-for": ip }, body: JSON.stringify(corpo) }));

describe("acesso privado no servidor", () => {
  it("desligado por padrão; ligado sem segredo falha fechado", () => {
    expect(modo({})).toBe("aberto");
    expect(modo({ MAXIMUS_ACESSO: "privado" })).toBe("mal-configurado");
    expect(modo({ MAXIMUS_ACESSO: "privado", MAXIMUS_DONO_TOKEN: TOK, MAXIMUS_SESSAO_SEGREDO: "curto" })).toBe("mal-configurado");
    expect(modo({ MAXIMUS_ACESSO: "privado", MAXIMUS_DONO_TOKEN: TOK, MAXIMUS_SESSAO_SEGREDO: SEG })).toBe("privado");
  });
  it("sessão: válida, adulterada, expirada, outro segredo, formato ruim", async () => {
    const agora = Date.now();
    const c = await criarSessao(SEG, agora);
    expect(await sessaoValida(c, SEG, agora + 1000)).toBe(true);
    expect(await sessaoValida(c.replace(/.$/, (x) => (x === "0" ? "1" : "0")), SEG, agora)).toBe(false);
    expect(await sessaoValida(c, SEG, agora + 13 * 3600_000)).toBe(false);
    expect(await sessaoValida(c, "x".repeat(32), agora)).toBe(false);
    for (const ruim of [undefined, "", "abc", "9999999999.zz", `${c}x`]) expect(await sessaoValida(ruim, SEG, agora)).toBe(false);
    const [exp, mac] = c.split(".");
    expect(await sessaoValida(`${Number(exp) + 99999}.${mac}`, SEG, agora)).toBe(false); // trocar a validade invalida o MAC
  });
  it("só a tela de acesso, o login e os estáticos ficam livres", () => {
    for (const p of ["/acesso", "/api/acesso", "/_next/static/a.js", "/favicon.ico"]) expect(caminhoLivre(p)).toBe(true);
    for (const p of ["/", "/api/chat", "/api/chat/stream", "/api/max/aprovar", "/acesso/x", "/api/acessoX"]) expect(caminhoLivre(p)).toBe(false);
  });
  it("comparação do token", () => {
    expect(tokenConfere(TOK, TOK)).toBe(true);
    expect(tokenConfere(TOK + "x", TOK)).toBe(false);
    expect(tokenConfere("curto", "curto")).toBe(false);
  });
  it("login: 404 desligado, 503 mal configurado, 401 token errado, 200 com cookie HttpOnly/Secure/Strict", async () => {
    expect((await post({ token: TOK }, "2.2.2.2")).status).toBe(404);
    vi.stubEnv("MAXIMUS_ACESSO", "privado");
    expect((await post({ token: TOK }, "2.2.2.3")).status).toBe(503);
    vi.stubEnv("MAXIMUS_DONO_TOKEN", TOK);
    vi.stubEnv("MAXIMUS_SESSAO_SEGREDO", SEG);
    expect((await post({ token: "errado-errado-errado" }, "2.2.2.4")).status).toBe(401);
    const ok = await post({ token: TOK }, "2.2.2.5");
    expect(ok.status).toBe(200);
    const sc = ok.headers.get("set-cookie") ?? "";
    expect(sc).toContain(`${COOKIE}=`);
    expect(sc.toLowerCase()).toMatch(/httponly/);
    expect(sc.toLowerCase()).toMatch(/secure/);
    expect(sc.toLowerCase()).toMatch(/samesite=strict/);
    expect(await sessaoValida(/maximus_sessao=([^;]+)/.exec(sc)![1], SEG)).toBe(true);
  });
  it("login: tentativas em rajada são limitadas (429)", async () => {
    vi.stubEnv("MAXIMUS_ACESSO", "privado");
    vi.stubEnv("MAXIMUS_DONO_TOKEN", TOK);
    vi.stubEnv("MAXIMUS_SESSAO_SEGREDO", SEG);
    const s: number[] = [];
    for (let i = 0; i < 8; i++) s.push((await post({ token: "errado-errado-errado" }, "9.9.9.9")).status);
    expect(s).toContain(429);
  });
});
