import { describe, expect, it } from "vitest";
import { ciclo, criar, devidas, excluir, logDe, pausar, rotinas, type Rotina } from "@/lib/rotinas";
import { emptyState, type State } from "@/lib/store";
import { addTask } from "@/lib/agenda";

const mk = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const em = (s: string) => new Date(s); // horário local

describe("rotinas dos agentes (locais, só internas)", () => {
  it("valida: agente inexistente, hora ruim, limite", () => {
    const a = mk();
    expect(typeof criar(a, { nome: "x", agente: "fantasma", tipo: "lembrete", hora: "08:00" })).toBe("string");
    expect(typeof criar(a, { nome: "x", agente: "concordia", tipo: "lembrete", hora: "25:00" })).toBe("string");
    expect(typeof criar(a, { nome: "x", agente: "concordia", tipo: "lembrete", hora: "08:00" })).toBe("object");
    expect(rotinas(a)).toHaveLength(1);
  });
  it("só roda depois da hora, uma vez por dia (deduplicação), e de novo no dia seguinte", () => {
    const a = mk();
    criar(a, { nome: "Bom dia", agente: "concordia", tipo: "lembrete", texto: "Beber água", hora: "08:00" });
    const s = emptyState();
    expect(ciclo(a, s, em("2026-12-17T07:59:00"))).toHaveLength(0);
    expect(ciclo(a, s, em("2026-12-17T08:01:00"))[0].resultado).toContain("Beber água");
    expect(ciclo(a, s, em("2026-12-17T09:30:00"))).toHaveLength(0); // já rodou hoje
    expect(ciclo(a, s, em("2026-12-18T08:05:00"))).toHaveLength(1);
    expect(logDe(a)).toHaveLength(2);
  });
  it("relatório do dia lê a agenda real; dias da semana são respeitados", () => {
    const a = mk();
    let s: State = emptyState();
    s = addTask(s, { texto: "Treino de pernas", data: "2026-12-17", hora: "18:00" } as never);
    const r = criar(a, { nome: "Relatório", agente: "prime", tipo: "relatorio_dia", hora: "07:00", dias: [4] }) as Rotina; // quinta (17/12/2026)
    expect(devidas([r], [], em("2026-12-18T08:00:00"))).toHaveLength(0); // sexta
    const n = ciclo(a, s, em("2026-12-17T07:30:00"));
    expect(n[0].resultado).toMatch(/1 pendente\(s\) hoje.*Treino de pernas/);
  });
  it("pausa e exclusão cancelam; entrada corrompida vira vazio", () => {
    const a = mk();
    const r = criar(a, { nome: "x", agente: "elo", tipo: "lembrete", hora: "06:00" }) as Rotina;
    pausar(a, r.id, false);
    expect(ciclo(a, emptyState(), em("2026-12-17T10:00:00"))).toHaveLength(0);
    pausar(a, r.id, true);
    excluir(a, r.id);
    expect(rotinas(a)).toHaveLength(0);
    a.setItem("maximus.rotinas.v1", "{lixo");
    expect(rotinas(a)).toEqual([]);
  });
});
