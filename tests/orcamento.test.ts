import { beforeEach, describe, expect, it } from "vitest";
import { LIMITES_PADRAO, _zerarParaTeste, diaDe, ehChaveDoServidor, limiteDe, painel, provedorDaBase, tentar } from "@/lib/orcamento";

beforeEach(() => _zerarParaTeste());
const T0 = Date.UTC(2026, 11, 12, 15, 0, 0);

describe("orçamento do servidor", () => {
  it("reconhece o provedor pelo endereço e ignora endereços do usuário", () => {
    expect(provedorDaBase("https://integrate.api.nvidia.com/v1")).toBe("nvidia");
    expect(provedorDaBase("https://api.groq.com/openai/v1")).toBe("groq");
    expect(provedorDaBase("https://generativelanguage.googleapis.com/v1beta/openai")).toBe("gemini");
    expect(provedorDaBase("https://ai-gateway.vercel.sh/v1")).toBe("gateway");
    expect(provedorDaBase("https://abc.trycloudflare.com/v1")).toBe(null);
    expect(provedorDaBase("lixo")).toBe(null);
  });
  it("recusa ao passar do limite por minuto e libera depois da janela", () => {
    const lim = LIMITES_PADRAO.openrouter.minuto;
    for (let i = 0; i < lim; i++) expect(tentar("openrouter", T0 + i).ok).toBe(true);
    expect(tentar("openrouter", T0 + lim)).toEqual({ ok: false, motivo: "minuto" });
    expect(tentar("openrouter", T0 + 61_000).ok).toBe(true);
  });
  it("recusa ao passar do limite do dia e zera no dia seguinte (Brasília)", () => {
    const env = { MAXIMUS_ORCAMENTO_GROQ: "3/100" };
    for (let i = 0; i < 3; i++) expect(tentar("groq", T0 + i * 70_000, env).ok).toBe(true);
    expect(tentar("groq", T0 + 300_000, env)).toEqual({ ok: false, motivo: "dia" });
    expect(tentar("groq", T0 + 24 * 3600_000, env).ok).toBe(true);
    expect(diaDe(Date.UTC(2026, 11, 13, 2, 59))).toBe("2026-12-12");
    expect(diaDe(Date.UTC(2026, 11, 13, 3, 0))).toBe("2026-12-13");
  });
  it("o gateway pago fica em zero até ser ligado de propósito", () => {
    expect(tentar("gateway", T0)).toEqual({ ok: false, motivo: "dia" });
    expect(tentar("gateway", T0, { MAXIMUS_ORCAMENTO_GATEWAY: "5/5" }).ok).toBe(true);
  });
  it("ignora configuração malformada e usa o padrão", () => {
    expect(limiteDe("nvidia", { MAXIMUS_ORCAMENTO_NVIDIA: "muito" })).toEqual(LIMITES_PADRAO.nvidia);
    expect(limiteDe("desconhecido", {})).toEqual({ dia: 100, minuto: 10 });
  });
  it("o painel mostra só contadores reais, sem chaves", () => {
    tentar("nvidia", T0);
    tentar("nvidia", T0 + 1);
    const p = painel(T0 + 2);
    const n = p.provedores.find((x) => x.provedor === "nvidia")!;
    expect(n).toMatchObject({ usadoHoje: 2, usadoUltimoMinuto: 2, limiteDia: 120 });
    expect(JSON.stringify(p)).not.toMatch(/key|chave|token/i);
  });
  it("só chaves guardadas no ambiente gastam o orçamento do servidor", () => {
    const env = { NVIDIA_API_KEY: "nvapi-segredo-do-servidor", CLOUDFLARE_API_TOKEN: "conta123:tokenCF-segredo" };
    expect(ehChaveDoServidor("nvapi-segredo-do-servidor", env)).toBe(true);
    expect(ehChaveDoServidor("tokenCF-segredo", env)).toBe(true);
    expect(ehChaveDoServidor("nvapi-do-usuario-no-navegador", env)).toBe(false);
    expect(ehChaveDoServidor("", env)).toBe(false);
  });
});
