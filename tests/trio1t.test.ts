import { describe, expect, it } from "vitest";
import { MAX_FULLPOWER, conselhoDoAmbiente, conselhoFullPower, rotearConselho } from "@/lib/conselho";
import { familia } from "@/lib/modelos";
import { PERFIS_PADRAO, comAmostragem, perfilDe } from "@/lib/parametros";
import { MODELOS_1T, montarTrio1T } from "@/lib/trio1t";

const OR = "sk-or-v1-chave-openrouter";
const NV = "nvapi-chave-da-nvidia";
const GQ = "gsk_chave_da_groq_123";

describe("trio de modelos de ~1T", () => {
  it("com OpenRouter + NVIDIA + Groq reúne Kimi, Ling e DeepSeek e um juiz de outra família", () => {
    const t = montarTrio1T({ openrouter: OR, nvidia: NV, groq: GQ });
    expect(t.trio).toEqual(["kimi", "ling", "deepseek"]);
    expect(t.faltam).toEqual([]);
    const fam = t.membros.map((m) => familia(m.m));
    expect(new Set(fam.slice(0, 3)).size).toBe(3);
    expect(t.juiz?.m).toBe("openai/gpt-oss-120b");
    expect(t.juizNaoIndependente).toBe(false);
    expect(fam.filter((f) => f === familia(t.juiz!.m)).length).toBe(1); // o juiz não repete família de outra voz
    expect(t.membros.length).toBeLessThanOrEqual(6);
  });
  it("sem chave da NVIDIA diz o que falta em vez de simular o DeepSeek", () => {
    const t = montarTrio1T({ openrouter: OR });
    expect(t.trio).toEqual(["kimi", "ling"]);
    expect(t.faltam).toEqual([{ familia: "deepseek", nome: "DeepSeek V4 Pro", precisa: ["nvidia"] }]);
    expect(t.membros.some((m) => /deepseek/.test(m.m))).toBe(false);
  });
  it("sem nenhuma chave não devolve ninguém", () => {
    const t = montarTrio1T({});
    expect(t.membros).toEqual([]);
    expect(t.faltam.length).toBe(MODELOS_1T.length);
  });
  it("o conselho do ambiente usa o trio por padrão; MAXIMUS_TRIO_1T=0 desliga", () => {
    const env = { OPENROUTER_API_KEY: OR, NVIDIA_API_KEY: NV, GROQ_API_KEY: GQ };
    const com = conselhoDoAmbiente({ ...env, MAXIMUS_TRIO_1T: "1" })!;
    expect(com.vozes.slice(0, 3).map((v) => familia(v.m))).toEqual(["kimi", "ling", "deepseek"]);
    expect(com.juiz.m).toBe("openai/gpt-oss-120b");
    expect(conselhoDoAmbiente(env)!.vozes.map((v) => v.m)).toEqual(com.vozes.map((v) => v.m));
    expect(conselhoDoAmbiente({ ...env, MAXIMUS_TRIO_1T: "0" })!.vozes.map((v) => v.m)).not.toEqual(com.vozes.map((v) => v.m));
  });
  it("Full Power junta o trio de 1T e todos os Nemotron com chave, com debate e sem cortar vozes", () => {
    const fp = conselhoFullPower({ OPENROUTER_API_KEY: OR, NVIDIA_API_KEY: NV, GROQ_API_KEY: GQ })!;
    const ms = fp.vozes.map((v) => v.m);
    expect(ms.slice(0, 3).map((m) => familia(m))).toEqual(["kimi", "ling", "deepseek"]);
    expect(ms.some((m) => m.includes("nemotron-3-ultra"))).toBe(true);
    expect(ms.some((m) => m.includes("nemotron-3-super"))).toBe(true);
    expect(fp.vozes.length).toBeLessThanOrEqual(MAX_FULLPOWER);
    expect(fp).toMatchObject({ sempre: true, debate: true, rotear: false });
    // sem chave nenhuma, não inventa conselho
    expect(conselhoFullPower({})).toBeNull();
    // só NVIDIA: entra o que a NVIDIA serve, nada de OpenRouter
    expect(conselhoFullPower({ NVIDIA_API_KEY: NV })!.vozes.every((v) => v.p === "nvidia")).toBe(true);
  });
});

describe("parâmetros por tarefa", () => {
  it("padrões: contas frias, criativo quente, juiz mais frio que as vozes, e dizem que não são medidos", () => {
    expect(PERFIS_PADRAO.matematica.voz.temperature).toBeLessThan(PERFIS_PADRAO.criativo.voz.temperature);
    for (const p of Object.values(PERFIS_PADRAO)) {
      expect(p.juiz.temperature).toBeLessThanOrEqual(p.voz.temperature);
      expect(p.fonte).toBe("padrão");
    }
  });
  it("perfil medido válido vence o padrão; fora da faixa é ignorado", () => {
    const ok = { matematica: { voz: { temperature: 0.1, top_p: 0.8 }, juiz: { temperature: 0, top_p: 0.8 } } };
    expect(perfilDe("matematica", ok)).toMatchObject({ fonte: "medido", voz: { temperature: 0.1 } });
    const ruim = { matematica: { voz: { temperature: 9, top_p: 0.8 }, juiz: { temperature: 0, top_p: 0.8 } } };
    expect(perfilDe("matematica", ruim).fonte).toBe("padrão");
    expect(perfilDe("geral", {}).fonte).toBe("padrão");
  });
  it("rotearConselho aplica a amostragem da tarefa e mantém a identidade do juiz", () => {
    const c = conselhoDoAmbiente({ OPENROUTER_API_KEY: OR, NVIDIA_API_KEY: NV, GROQ_API_KEY: GQ, MAXIMUS_TRIO_1T: "1" })!;
    const { conselho, tarefa } = rotearConselho(c, "Calcule a integral de 3x² de 0 a 2 e resolva a equação x² − 5x + 6 = 0");
    expect(tarefa).toBe("matematica");
    expect(conselho.vozes).toContain(conselho.juiz);
    expect(conselho.juiz.cfg.temperature).toBe(PERFIS_PADRAO.matematica.juiz.temperature);
    const outra = conselho.vozes.find((v) => v !== conselho.juiz)!;
    expect(outra.cfg.temperature).toBe(PERFIS_PADRAO.matematica.voz.temperature);
    expect(c.juiz.cfg.temperature).toBeUndefined(); // o original não foi alterado
  });
  it("comAmostragem não altera a configuração original", () => {
    const base = { base: "https://x", model: "m" };
    expect(comAmostragem(base, { temperature: 0.2, top_p: 0.9 })).toEqual({ ...base, temperature: 0.2, top_p: 0.9 });
    expect(base).toEqual({ base: "https://x", model: "m" });
  });
});
