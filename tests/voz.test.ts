import { describe, expect, it } from "vitest";
import { interpret } from "@/lib/commands";
import { paraFala } from "@/lib/fala";
import { buildSystemPrompt } from "@/lib/modes";

describe("modo voz", () => {
  it.each(["modo voz", "Conversar por voz", "falar comigo por voz", "ativar modo voz", "conversa comigo"])("abre a conversa por voz: %s", (t) => {
    expect(interpret(t)?.action.kind).toBe("jarvis");
  });
  it("modo jarvis continua sendo o modo Central", () => {
    const a = interpret("modo jarvis")?.action;
    expect(a).toMatchObject({ kind: "setMode", mode: "jarvis" });
  });
  it("frases comuns não abrem a voz", () => {
    for (const t of ["agende conversa com o chefe amanhã", "como conversar com meu filho", "voz do dono"]) {
      expect(interpret(t)?.action.kind).not.toBe("jarvis");
    }
  });
});

describe("paraFala", () => {
  it("tira Markdown, código e links", () => {
    const t = paraFala("# Plano\n\n- **Dormir** cedo\n- veja [o guia](https://x.test)\n\n```js\nalert(1)\n```\nFim.");
    expect(t).not.toMatch(/[*#`\[\]]|alert|https/);
    expect(t).toContain("Dormir cedo");
    expect(t).toContain("o guia");
  });
  it("corta em fim de frase", () => {
    const frase = "Esta é uma frase de teste bem comprida para o corte. ";
    const t = paraFala(frase.repeat(40), 650);
    expect(t.length).toBeLessThanOrEqual(650);
    expect(t.endsWith(".")).toBe(true);
  });
});

describe("fé no prompt", () => {
  it("diz que o projeto é católico e não impõe", () => {
    const p = buildSystemPrompt("jarvis");
    expect(p).toContain("cristão católico");
    expect(p).toContain("sem impor");
  });
});

describe("cérebro local", () => {
  it("respostas começam em maiúscula mesmo sem nome no perfil", async () => {
    const { think } = await import("@/lib/brain");
    const out = think({ mode: "jarvis", profile: {}, messages: [{ role: "user", content: "como dormir melhor" }], goals: [] });
    expect(out.text[0]).toBe(out.text[0].toUpperCase());
  });
});

describe("agenda por voz", () => {
  it("entende 'qual minha agenda de hoje'", () => {
    expect(interpret("qual minha agenda de hoje")?.action.kind).toBe("agenda");
    expect(interpret("qual é a agenda de amanhã")?.action.kind).toBe("agenda");
  });
});

describe("paraFala com fórmulas", () => {
  it("não lê LaTeX em voz alta", () => {
    const t = paraFala("A área é $\\pi r^2$ e vale:\n$$E = mc^2$$\nFim.");
    expect(t).not.toMatch(/[$\\^{}]/);
    expect(t).toContain("uma fórmula");
  });
  it("dinheiro continua sendo dito", () => {
    expect(paraFala("Custa R$ 5 e R$ 10.")).toContain("R$ 5");
  });
});
