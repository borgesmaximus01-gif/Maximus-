import { describe, expect, it } from "vitest";
import { AGENTS } from "@/lib/agents";
import { DOUTRINA, METODOS_AGENTE, blocoDoMetodo, metodoDe, promptDoMetodo } from "@/lib/agentesMetodo";
import { MODO_DO_AGENTE } from "@/lib/ordens";
import { AGENTE_DA_TAREFA } from "@/lib/fabrica/ia";

describe("método de pensar dos agentes", () => {
  const ids = Object.keys(AGENTS);
  it("todo agente tem método completo", () => {
    for (const id of ids) {
      const m = metodoDe(id);
      expect(m, id).not.toBeNull();
      expect(m!.pensa.length, id).toBeGreaterThanOrEqual(3);
      expect(m!.entrega.length, id).toBeGreaterThan(15);
      expect(m!.verifica.length, id).toBeGreaterThanOrEqual(2);
      expect(m!.escala.length, id).toBeGreaterThan(15);
    }
  });
  it("não há método para agente que não existe", () => {
    for (const id of Object.keys(METODOS_AGENTE)) expect(AGENTS[id], id).toBeDefined();
  });
  it("cada agente tem método próprio (nada copiado entre agentes)", () => {
    const vistos = new Set(ids.map((id) => metodoDe(id)!.pensa.join("|")));
    expect(vistos.size).toBe(ids.length);
  });
  it("a doutrina manda agir sozinho, calibrar a certeza e parar antes do irreversível", () => {
    const d = DOUTRINA.toLowerCase();
    expect(d).toMatch(/sozinho/);
    expect(d).toMatch(/certeza|incerte/);
    expect(d).toMatch(/irrevers/);
  });
  it("o prompt e o bloco local trazem o método do agente certo", () => {
    const m = metodoDe("sirius")!;
    expect(promptDoMetodo("sirius")).toContain(m.pensa[0]);
    expect(promptDoMetodo("sirius")).toContain(DOUTRINA);
    expect(blocoDoMetodo("sirius")).toContain(m.escala);
    expect(promptDoMetodo("inexistente")).toBe(DOUTRINA);
    expect(blocoDoMetodo("inexistente")).toBe("");
  });
  it("sem promessa de superioridade: o texto não diz 'melhor que humanos'", () => {
    const tudo = JSON.stringify(METODOS_AGENTE).toLowerCase() + DOUTRINA.toLowerCase();
    expect(tudo).not.toMatch(/melhor que (os )?humanos|infal[ií]vel|nunca erra/);
  });
  it("cada agente do app mapeia para um modo e as tarefas da Fábrica usam agentes reais", () => {
    for (const id of ids) expect(MODO_DO_AGENTE[id], id).toBeDefined();
    for (const id of Object.values(AGENTE_DA_TAREFA)) expect(AGENTS[id], id).toBeDefined();
  });
});
