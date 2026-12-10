import { describe, expect, it } from "vitest";
import { addCustom, addGoal, emptyState, hoje, levelOf, missionsOf, removeGoal, streakOf, toggleGoal, toggleMission } from "@/lib/store";

describe("estado local", () => {
  it("missões dão e tiram XP e contam sequência", () => {
    let s = emptyState();
    const d = hoje(new Date(2026, 0, 10));
    s = toggleMission(s, d, "corpo");
    expect(s.xp).toBe(10);
    expect(streakOf(s, new Date(2026, 0, 10))).toBe(1);
    s = toggleMission(s, hoje(new Date(2026, 0, 9)), "foco");
    expect(streakOf(s, new Date(2026, 0, 10))).toBe(2);
    expect(streakOf(s, new Date(2026, 0, 12))).toBe(0); // pulou o dia 11
    s = toggleMission(s, d, "corpo");
    expect(s.xp).toBe(10);
    expect(levelOf(250)).toEqual({ nivel: 3, dentro: 50 });
  });
  it("sequência de ontem continua valendo antes de concluir algo hoje", () => {
    let s = emptyState();
    s = toggleMission(s, hoje(new Date(2026, 0, 9)), "corpo");
    expect(streakOf(s, new Date(2026, 0, 10))).toBe(1);
  });
  it("missão personalizada é limpa e limitada", () => {
    let s = emptyState();
    const d = hoje();
    s = addCustom(s, d, "  ligar\u0000 para a mãe ");
    expect(missionsOf(s, d).at(-1)?.texto).toBe("ligar para a mãe");
    for (let i = 0; i < 20; i++) s = addCustom(s, d, `m${i}`);
    expect(s.custom[d]).toHaveLength(12);
    expect(addCustom(s, d, "   ")).toBe(s);
  });
  it("metas: adicionar, concluir (+30 XP, reversível), remover e limites", () => {
    let s = addGoal(emptyState(), "Saúde", "Correr 5 km");
    expect(s.goals).toHaveLength(1);
    const id = s.goals[0].id;
    s = toggleGoal(s, id);
    expect(s.xp).toBe(30);
    expect(s.goals[0].feito).toBe(true);
    s = toggleGoal(s, id);
    expect(s.xp).toBe(0);
    s = toggleGoal(s, id);
    s = removeGoal(s, id);
    expect(s.goals).toHaveLength(0);
    expect(s.xp).toBe(0); // remover uma meta concluída devolve o XP
    expect(addGoal(emptyState(), "x", "  ")).toEqual(emptyState());
    let full = emptyState();
    for (let i = 0; i < 25; i++) full = addGoal(full, "Outra", `g${i}`);
    expect(full.goals).toHaveLength(20);
    expect(toggleGoal(full, "nao-existe")).toBe(full);
  });
});
