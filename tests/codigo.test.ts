import { describe, expect, it } from "vitest";
import { CODIGO, lerMetodo, METODOS, promptCodigo, TRACOS } from "@/lib/codigo";
import { think } from "@/lib/brain";
import { buildSystemPrompt, CRITIQUE_PROMPT } from "@/lib/modes";
import type { ModeId } from "@/lib/security";

const ask = (mode: ModeId, content: string) => think({ mode, profile: {}, messages: [{ role: "user", content }] }).text;

describe("código de honra e métodos", () => {
  it("todo artigo tem referência e os traços não citam pessoas reais", () => {
    for (const a of CODIGO) expect(a.ref).toMatch(/^cf\. |CIC/);
    const tudo = JSON.stringify(TRACOS) + promptCodigo();
    for (const nome of ["Goggins", "Olavo", "Enéas", "Eneas", "Caveira", "Alfred", "Jarvis", "JARVIS"]) expect(tudo).not.toContain(nome);
  });
  it("reconhece métodos com barra, acentos e apelidos", () => {
    expect(lerMetodo("/decidir trocar de emprego")).toMatchObject({ metodo: { id: "decidir" }, assunto: "trocar de emprego" });
    expect(lerMetodo("/Revisão")?.metodo.id).toBe("revisao");
    expect(lerMetodo("/missao correr 10 km")?.metodo.id).toBe("plano");
    expect(lerMetodo("/inexistente oi")).toBeNull();
    expect(lerMetodo("decidir algo")).toBeNull();
    expect(lerMetodo("/plano " + "x".repeat(1000))?.assunto.length).toBe(400);
  });
  it("o prompt do sistema inclui postura de comando, veredito e o método chamado", () => {
    const p = buildSystemPrompt("jarvis", undefined, undefined, { ultima: "/depurar meu sono" });
    expect(p).toContain("Sem bajulação");
    expect(p).toContain("Postura de comando");
    expect(p).toContain("Código de honra");
    expect(p).toContain("chamou o método /depurar");
    expect(buildSystemPrompt("jarvis")).not.toContain("chamou o método");
    expect(CRITIQUE_PROMPT).toContain("elogio sem fato");
  });
  it("todo método responde no cérebro local, com ou sem assunto", () => {
    for (const m of METODOS) {
      expect(ask("jarvis", `/${m.id} terminar o TCC`)).toContain(m.passos[0]);
      expect(ask("mente", `/${m.id}`)).toContain(`/${m.id} trocar de emprego`);
    }
  });
});

describe("postura do MAXIMUS no cérebro local", () => {
  it("pedido de validação recebe exame, não concordância", () => {
    const r = ask("jarvis", "Briguei com meu irmão e acho que tenho razão, estou certo?");
    expect(r).toMatch(/não vou concordar só para agradar/i);
    expect(r).toContain("**Verdade:**");
    expect(r).toContain("**Caridade:**");
    expect(r).toMatch(/raiva/);
  });
  it("meta declarada vira missão com ordem e prazo", () => {
    const r = ask("jarvis", "Minha meta é ler 12 livros em 6 meses");
    expect(r).toContain("**missão**");
    expect(r).toContain("ler 12 livros em 6 meses");
    expect(r).toContain("24 semanas");
    expect(r).toContain("**Primeira ordem:**");
    expect(r).not.toMatch(/parabéns|incrível|excelente ideia/i);
  });
  it("pergunta sobre meta não vira missão", () => {
    expect(ask("jarvis", "quero aprender inglês, por onde começo?")).not.toContain("**missão**");
  });
  it("mostra o código de honra quando pedido", () => {
    const r = ask("espiritualidade", "qual é o seu código de honra?");
    for (const a of CODIGO) expect(r).toContain(a.titulo);
  });
});
