import { describe, expect, it } from "vitest";
import { ORCAMENTO_PADRAO, ORCAMENTO_PEQUENO, ajustarHistorico, estimarTokens, orcamentoDe, textoParaTarefa, type Mensagem } from "../src/lib/contexto";
import { classificarTarefa } from "../src/lib/modelos";

const m = (role: Mensagem["role"], content: string): Mensagem => ({ role, content });

describe("contexto dos modelos", () => {
  it("o nó Kaggle (modelo pequeno) recebe orçamento menor", () => {
    expect(orcamentoDe("https://abc-def.trycloudflare.com/v1")).toBe(ORCAMENTO_PEQUENO);
    expect(orcamentoDe("https://api.groq.com/openai/v1")).toBe(ORCAMENTO_PADRAO);
  });
  it("cabe tudo: devolve igual", () => {
    const l = [m("system", "s"), m("user", "oi"), m("assistant", "olá"), m("user", "e aí")];
    expect(ajustarHistorico(l, 5000)).toBe(l);
  });
  it("estoura: mantém o sistema e as mais recentes, avisa o que saiu e nunca perde a última pergunta", () => {
    const grande = "x".repeat(3600); // ≈ 1000 tokens
    const l = [m("system", "regras"), m("user", grande), m("assistant", grande), m("user", grande), m("assistant", grande), m("user", "pergunta final")];
    const r = ajustarHistorico(l, 2200);
    expect(r[0].content).toBe("regras");
    expect(r[r.length - 1].content).toBe("pergunta final");
    expect(r.some((x) => /ficaram de fora/.test(x.content))).toBe(true);
    expect(r.reduce((n, x) => n + estimarTokens(x.content), 0)).toBeLessThanOrEqual(2200 + 80);
    expect(r.length).toBeLessThan(l.length + 1);
  });
  it("última mensagem sozinha acima do orçamento é cortada no começo, não descartada", () => {
    const r = ajustarHistorico([m("system", "s"), m("user", "a".repeat(40_000))], 1000);
    const u = r[r.length - 1];
    expect(u.role).toBe("user");
    expect(u.content.startsWith("[início cortado")).toBe(true);
    expect(u.content.length).toBeLessThan(5000);
  });
  it("complemento curto herda a tarefa da pergunta anterior", () => {
    const hist = [m("user", "Escreva uma função em Python que ordene uma lista de números"), m("assistant", "ok"), m("user", "agora com tipos")];
    expect(classificarTarefa("agora com tipos")).not.toBe("codigo");
    expect(classificarTarefa(textoParaTarefa(hist))).toBe("codigo");
  });
  it("pergunta completa ou sem assunto anterior não herda nada", () => {
    expect(textoParaTarefa([m("user", "Como funciona a fotossíntese nas plantas, em linhas gerais e com exemplos práticos do dia a dia?")])).toMatch(/^Como funciona/);
    const h = [m("user", "Escreva um código em Python"), m("assistant", "ok"), m("user", "Qual a capital da França e por que ela virou capital ao longo da história medieval?")];
    expect(textoParaTarefa(h)).toBe(h[2].content);
    expect(textoParaTarefa([m("user", "oi")])).toBe("oi");
  });
});
