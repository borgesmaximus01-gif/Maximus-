import { describe, expect, it } from "vitest";
import { conselhoDoAmbiente, conselhoDosCabecalhos, modeloParaPergunta } from "@/lib/conselho";

const K = "k".repeat(20);

describe("conselho do ambiente (já nasce ativo)", () => {
  it("sem chaves no servidor não inventa IA", () => {
    expect(conselhoDoAmbiente({})).toBeNull();
    expect(conselhoDoAmbiente({ GROQ_API_KEY: "curta" })).toBeNull();
    expect(conselhoDosCabecalhos(new Headers())).toBeNull();
  });

  it("com Groq, o juiz é o GPT-OSS 120B e o auxiliar é o GPT-OSS 20B", () => {
    const c = conselhoDoAmbiente({ GROQ_API_KEY: K })!;
    expect(c.juiz.cfg.model).toBe("openai/gpt-oss-120b");
    expect(c.auxiliar?.cfg.model).toBe("openai/gpt-oss-20b");
    expect(c.origem).toBe("ambiente");
  });

  it("com várias chaves, monta um conselho de vários modelos distintos", () => {
    const c = conselhoDoAmbiente({ GROQ_API_KEY: K, OPENROUTER_API_KEY: K, NVIDIA_API_KEY: K, GEMINI_API_KEY: K })!;
    expect(c.vozes.length).toBeGreaterThan(2);
    expect(new Set(c.vozes.map((v) => v.cfg.model.replace(/:free$/, ""))).size).toBe(c.vozes.length);
    expect(c.vozes).toContain(c.juiz);
  });

  it("cada voz só recebe a chave do próprio provedor", () => {
    const c = conselhoDoAmbiente({ GROQ_API_KEY: "g".repeat(20), OPENROUTER_API_KEY: "o".repeat(20) })!;
    for (const v of c.vozes) expect(v.key).toBe(v.cfg.base.includes("groq") ? "g".repeat(20) : "o".repeat(20));
  });

  it("o cabeçalho do usuário continua mandando mais que o ambiente", () => {
    expect(conselhoDosCabecalhos(new Headers({ "x-maximus-conselho": "{" }))).toBe("invalido");
  });

  it("roteia: simples vai ao leve, difícil ao grande", () => {
    const c = conselhoDoAmbiente({ GROQ_API_KEY: K })!;
    const base = { key: c.juiz.key, cfg: c.juiz.cfg };
    expect(modeloParaPergunta(base, c, "oi, tudo bem?").cfg.model).toBe("openai/gpt-oss-20b");
    expect(modeloParaPergunta(base, c, "Explique por que a entropia aumenta e compare com a energia livre").cfg.model).toBe("openai/gpt-oss-120b");
  });

  it("não troca o modelo de quem configurou o próprio", () => {
    const c = conselhoDoAmbiente({ GROQ_API_KEY: K })!;
    const proprio = { ...c, origem: undefined };
    const base = { key: "x", cfg: { base: "b", model: "meu/modelo" } };
    expect(modeloParaPergunta(base, proprio, "oi").cfg.model).toBe("meu/modelo");
  });
});
