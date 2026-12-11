import { describe, expect, it } from "vitest";
import { addTask } from "@/lib/agenda";
import { AGENTS } from "@/lib/agents";
import { ANDARES, agentesDoAndar, aplicar, autonomiaDe, dispensar, operar, planos, registrar, setAutonomia } from "@/lib/operacao";
import { addGoal, emptyState, parseState } from "@/lib/store";

const D = "2026-12-10";

describe("motor de operação dos agentes", () => {
  it("todo agente tem andar e atividade", () => {
    const todos = ANDARES.flatMap((a) => agentesDoAndar(a.area));
    expect(new Set(todos).size).toBe(Object.keys(AGENTS).length);
    const op = operar(emptyState(), D, 9 * 60);
    for (const id of Object.keys(AGENTS)) expect(op.atividades[id]).toBeDefined();
  });

  it("acha conflito na agenda e propõe remarcar para um horário livre", () => {
    let s = addTask(emptyState(), { texto: "Reunião", data: D, hora: "10:00", dur: 60 });
    s = addTask(s, { texto: "Dentista", data: D, hora: "10:30", dur: 30 });
    const op = operar(s, D, 8 * 60);
    const r = op.relatorios.find((x) => x.id.startsWith("conflito:"));
    expect(r?.proposta?.kind).toBe("mover");
    const depois = aplicar(s, r!.proposta!);
    expect(operar(depois, D, 8 * 60).relatorios.some((x) => x.id.startsWith("conflito:"))).toBe(false);
  });

  it("propõe primeiro passo para meta sem tarefa e três planos com recomendação", () => {
    const s = addGoal(emptyState(), "Estudos", "Ler a Suma Teológica");
    const op = operar(s, D, 9 * 60);
    const r = op.relatorios.find((x) => x.id.startsWith("passo:"));
    expect(r?.proposta?.kind).toBe("nova");
    expect(op.planos[0].planos).toHaveLength(3);
    expect(op.planos[0].recomendado).toBe(0);
    expect(planos("x").map((p) => p.nome)).toHaveLength(3);
  });

  it("autonomia começa em 'sugerir'; dispensar e registrar persistem pelo esquema", () => {
    let s = emptyState();
    expect(autonomiaDe(s)).toBe("sugerir");
    s = registrar(dispensar(setAutonomia(s, "agir"), "atraso:abc"), "teste", 1);
    const volta = parseState(JSON.parse(JSON.stringify(s)));
    expect(volta?.operacao?.autonomia).toBe("agir");
    expect(volta?.operacao?.dispensados).toContain("atraso:abc");
    expect(volta?.operacao?.log[0].texto).toBe("teste");
  });

  it("só propõe mudanças: operar não altera o estado", () => {
    const s = addTask(emptyState(), { texto: "Velha", data: "2026-12-01" });
    const antes = JSON.stringify(s);
    operar(s, D, 9 * 60);
    expect(JSON.stringify(s)).toBe(antes);
  });
});
