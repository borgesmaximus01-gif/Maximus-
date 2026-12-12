import { describe, expect, it } from "vitest";
import { resolverMatematica as r } from "@/lib/matematica";
import { think } from "@/lib/brain";

describe("calculadora do cérebro local", () => {
  it("entende contas faladas em português", () => {
    expect(r("8 vezes 7")).toContain("**56**");
    expect(r("quanto é 8 vezes 7?")).toBe("8 × 7 = **56**");
    expect(r("Quanto é oito vezes sete")).toContain("**56**");
    expect(r("quanto é 8x7")).toContain("**56**");
    expect(r("dois mais três vezes quatro")).toContain("**14**");
    expect(r("vinte e três menos dez")).toContain("**13**");
    expect(r("dois mil e quinhentos dividido por cinco")).toContain("**500**");
  });
  it("percentual, raiz, potência, parênteses e decimais", () => {
    expect(r("15% de 200")).toContain("**30**");
    expect(r("quanto é 10 por cento de 50?")).toContain("**5**");
    expect(r("raiz quadrada de 144")).toContain("**12**");
    expect(r("raiz de 2")).toContain("**1,4142135624**");
    expect(r("2 elevado a 10")).toContain("**1.024**");
    expect(r("5 ao quadrado")).toContain("**25**");
    expect(r("2^3^2")).toContain("**512**");
    expect(r("(3 + 4) * 2")).toContain("**14**");
    expect(r("1,5 + 2,25")).toContain("**3,75**");
    expect(r("1.000 + 500")).toContain("**1.500**");
    expect(r("-3 + 5")).toContain("**2**");
  });
  it("erros matemáticos viram explicação, não travamento", () => {
    expect(r("5 dividido por 0")).toMatch(/zero/i);
    expect(r("raiz de -4")).toBeNull(); // "-4" depois de "raiz" não é número positivo
    expect(r("2 elevado a 99999")).toBeNull();
  });
  it("só responde se a mensagem INTEIRA for uma conta", () => {
    expect(r("oi")).toBeNull();
    expect(r("7")).toBeNull();
    expect(r("monte um treino de 3 dias por semana")).toBeNull();
    expect(r("tenho 8 vezes mais trabalho que ele, o que faço?")).toBeNull();
    expect(r("quem foi napoleão?")).toBeNull();
    expect(r("1 + ")).toBeNull();
    expect(r("a".repeat(500))).toBeNull();
  });
  it("não executa código", () => {
    expect(r("process.exit(1) + 1")).toBeNull();
    expect(r("1; alert(1)")).toBeNull();
  });
});

describe("cérebro local: conta e honestidade", () => {
  const msg = (content: string, mode = "jarvis") => think({ mode: mode as never, profile: {}, messages: [{ role: "user", content }], goals: [] });
  it("8 vezes 7 é respondido na hora e marcado como exato", () => {
    const o = msg("8 vezes 7");
    expect(o.text).toContain("56");
    expect(o.exato).toBe(true);
  });
  it("pergunta geral sem modelo: admite o limite e aponta o Conselho de IAs, sem a apresentação genérica", () => {
    const o = msg("Por que o céu é azul?");
    expect(o.text).toMatch(/Conselho de IAs/);
    expect(o.text).not.toMatch(/Cuido do corpo/);
  });
  it("saudação continua recebendo a apresentação", () => {
    expect(msg("oi").text).toMatch(/Cuido do corpo/);
  });
  it("crise continua tendo prioridade sobre a conta", () => {
    expect(msg("quero me matar").flag).toBe("crise");
  });
});
