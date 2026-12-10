import { describe, expect, it, vi } from "vitest";
import { addCustom, addGoal, emptyState, exportBackup, hoje, levelOf, load, loadChats, missionsOf, parseBackup, removeGoal, saveChats, streakOf, toggleGoal, toggleMission } from "@/lib/store";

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

describe("memória de conversas e backup", () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };

  it("guarda só as últimas 30 mensagens por modo, sem a abertura fixa, e recarrega validado", () => {
    vi.stubGlobal("localStorage", mem());
    const msgs = Array.from({ length: 45 }, (_, i) => ({ role: "user" as const, content: `m${i}` }));
    saveChats({ treino: [{ role: "assistant", content: "abertura", intro: true }, ...msgs], mente: [] });
    const back = loadChats();
    expect(back.treino).toHaveLength(30);
    expect(back.treino?.[0].content).toBe("m15");
    expect(back.mente).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it("descarta dados adulterados no localStorage em vez de quebrar", () => {
    const ls = mem();
    vi.stubGlobal("localStorage", ls);
    ls.setItem("maximus.chats.v1", JSON.stringify({ treino: [{ role: "system", content: "x" }] }));
    expect(loadChats()).toEqual({});
    ls.setItem("maximus.chats.v1", "{quebrado");
    expect(loadChats()).toEqual({});
    ls.setItem("maximus.v1", JSON.stringify({ xp: -1 }));
    expect(load()).toEqual(emptyState());
    vi.unstubAllGlobals();
  });

  it("backup: ida e volta preserva tudo", () => {
    let s = addGoal(emptyState(), "Saúde", "Correr 5 km");
    s = toggleMission(s, "2026-01-10", "corpo");
    const chats = { sono: [{ role: "user" as const, content: "durmo mal" }, { role: "assistant" as const, content: "ok", tag: "local" as const }] };
    const back = parseBackup(exportBackup(s, chats));
    expect(back?.state).toEqual(s);
    expect(back?.chats).toEqual(chats);
  });

  it("backup: recusa lixo, campos extras, versão errada, papel system e arquivo enorme", () => {
    const good = JSON.parse(exportBackup(emptyState(), {}));
    expect(parseBackup("não é json")).toBeNull();
    expect(parseBackup(JSON.stringify({ ...good, extra: 1 }))).toBeNull();
    expect(parseBackup(JSON.stringify({ ...good, versao: 2 }))).toBeNull();
    expect(parseBackup(JSON.stringify({ ...good, app: "outro" }))).toBeNull();
    expect(parseBackup(JSON.stringify({ ...good, chats: { treino: [{ role: "system", content: "x" }] } }))).toBeNull();
    expect(parseBackup(JSON.stringify({ ...good, state: { ...good.state, xp: 1e12 } }))).toBeNull();
    expect(parseBackup(JSON.stringify({ ...good, chats: { admin: [] } }))).toBeNull();
    expect(parseBackup("x".repeat(2_000_001))).toBeNull();
    expect(parseBackup(JSON.stringify(good))).not.toBeNull();
  });
});
