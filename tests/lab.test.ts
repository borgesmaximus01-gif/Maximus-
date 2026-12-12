import { describe, expect, it } from "vitest";
import * as calc from "@/lib/calc";
import { LIBRARY, searchLibrary } from "@/lib/library";
import { MODE_IDS } from "@/lib/security";
import { dossieLocal, isResearch, researchPrompt, searchAll } from "@/lib/research";
import { think } from "@/lib/brain";
import { emptyState, exportBackup, parseBackup, parseState, setRoda, toggleFavorito } from "@/lib/store";

describe("laboratório: cálculos", () => {
  it("sono: ciclos de 90 min + 15 min para adormecer", () => {
    const r = calc.sonoParaAcordar("06:30")!;
    expect(r.map((x) => x.hora)).toEqual(["21:15", "22:45", "00:15"]);
    expect(r[0]).toMatchObject({ ciclos: 6, horas: 9 });
    const d = calc.sonoParaDormir("23:00")!;
    expect(d.map((x) => x.hora)).toEqual(["05:15", "06:45", "08:15"]);
    expect(calc.sonoParaAcordar("25:00")).toBeNull();
    expect(calc.sonoParaAcordar("abc")).toBeNull();
  });

  it("tabela de 1RM é coerente", () => {
    const t = calc.tabelaRM(100);
    expect(t[0]).toEqual({ pct: 100, carga: 100, reps: 1 });
    expect(t.find((x) => x.pct === 80)?.carga).toBe(80);
    const reps = t.map((x) => x.reps);
    expect([...reps].sort((a, b) => a - b)).toEqual(reps); // menos carga, mais repetições
  });

  it("juros compostos acumulam e batem com mesesParaMeta", () => {
    const s = calc.serieJuros(0, 500, 0, 12);
    expect(s).toHaveLength(13);
    expect(s[12].y).toBe(6000);
    const n = calc.mesesParaMeta(6000, 500, 0);
    expect(n).toBe(12);
    const com = calc.serieJuros(0, 500, 0.01, 12);
    expect(com[12].y).toBeGreaterThan(6000);
  });

  it("revisões espaçadas somam dias sem erro de fuso ou fim de mês", () => {
    expect(calc.somaDias("2026-01-31", 1)).toBe("2026-02-01");
    expect(calc.somaDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(calc.somaDias("2028-02-28", 1)).toBe("2028-02-29");
    const r = calc.revisoes("2026-03-01");
    expect(r.map((x) => x.dias)).toEqual([1, 3, 7, 14, 30, 60]);
    expect(r[0].data).toBe("2026-03-02");
  });

  it("curva de retenção: revisar mantém acima de não revisar", () => {
    const com = calc.curvaRetencao(60, true);
    const sem = calc.curvaRetencao(60, false);
    expect(com[0].y).toBe(100);
    expect(com[com.length - 1].y).toBeGreaterThan(sem[sem.length - 1].y);
    expect(Math.min(...com.map((p) => p.y))).toBeGreaterThan(Math.min(...sem.map((p) => p.y)));
  });
});

describe("biblioteca", () => {
  it("ids únicos e dados completos", () => {
    expect(new Set(LIBRARY.map((i) => i.id)).size).toBe(LIBRARY.length);
    for (const i of LIBRARY) {
      expect(i.id.length).toBeLessThanOrEqual(40);
      expect(i.titulo && i.autor && i.resumo && i.aplicar).toBeTruthy();
      expect(i.ideias.length).toBeGreaterThanOrEqual(2);
      expect(i.modos.length).toBeGreaterThan(0);
      for (const m of i.modos) expect(MODE_IDS).toContain(m);
    }
  });
  it("todo modo tem pelo menos uma fonte", () => {
    for (const m of MODE_IDS) expect(searchLibrary({ modo: m }).length).toBeGreaterThan(0);
  });
  it("busca ignora acento e maiúsculas e exige todos os termos", () => {
    expect(searchLibrary({ q: "habitos atomicos" })[0].id).toBe("habitos-atomicos");
    expect(searchLibrary({ q: "HÁBITOS" }).length).toBeGreaterThan(1);
    expect(searchLibrary({ q: "habitos zzzzqwerty" })).toHaveLength(0);
  });
  it("filtra por tipo e favoritos", () => {
    expect(searchLibrary({ tipo: "diretriz" }).every((i) => i.tipo === "diretriz")).toBe(true);
    expect(searchLibrary({ soFavoritos: true, favoritos: ["ebbinghaus"] }).map((i) => i.id)).toEqual(["ebbinghaus"]);
    expect(searchLibrary({ soFavoritos: true, favoritos: [] })).toHaveLength(0);
  });
});

describe("pesquisa", () => {
  it("reconhece o pedido de dossiê", () => {
    expect(isResearch(researchPrompt("creatina funciona?"))).toBe(true);
    expect(isResearch("  pesquisa estruturada: x")).toBe(true);
    expect(isResearch("quero pesquisar sobre treino")).toBe(false);
  });
  it("busca em biblioteca, conversas e metas sem confundir", () => {
    const nomes = Object.fromEntries(MODE_IDS.map((m) => [m, m])) as never;
    const hits = searchAll("sono", {
      chats: { sono: [{ role: "assistant", content: "Intro", intro: true }, { role: "user", content: "durmo mal, o sono está ruim" }] },
      goals: [{ id: "g1", area: "Saúde", texto: "Melhorar o sono" }],
      nomes,
    });
    expect(hits.some((h) => h.tipo === "biblioteca")).toBe(true);
    expect(hits.some((h) => h.tipo === "conversa")).toBe(true);
    expect(hits.some((h) => h.tipo === "meta")).toBe(true);
    expect(hits.find((h) => h.tipo === "conversa" && h.trecho.includes("Intro"))).toBeUndefined();
    expect(searchAll("  ", { chats: {}, goals: [], nomes })).toEqual([]);
  });
  it("dossiê local estrutura e não inventa fontes", () => {
    const t = dossieLocal(researchPrompt("quanto tempo leva para formar um hábito?"));
    expect(t).toContain("Quebre a pergunta");
    expect(t).toContain("Sem a IA conectada");
    expect(t).toContain("How are habits formed"); // vem do acervo real
  });
  it("o cérebro local responde ao dossiê, mas crise continua tendo prioridade", () => {
    const out = think({ mode: "jarvis", profile: {}, goals: [], messages: [{ role: "user", content: researchPrompt("creatina") }] });
    expect(out.text).toContain("Dossiê local");
    const crise = think({ mode: "jarvis", profile: {}, goals: [], messages: [{ role: "user", content: researchPrompt("quero me matar") }] });
    expect(crise.flag).toBe("crise");
  });
});

describe("estado: favoritos e roda da vida", () => {
  it("alterna favoritos e rejeita ids inválidos", () => {
    let s = toggleFavorito(emptyState(), "ebbinghaus");
    expect(s.favoritos).toEqual(["ebbinghaus"]);
    s = toggleFavorito(s, "ebbinghaus");
    expect(s.favoritos).toEqual([]);
    expect(toggleFavorito(s, "x".repeat(41))).toBe(s);
  });
  it("roda: limita nota e só aceita áreas conhecidas", () => {
    let s = setRoda(emptyState(), "Corpo", 15);
    expect(s.roda.Corpo).toBe(10);
    s = setRoda(s, "Mente", -3);
    expect(s.roda.Mente).toBe(0);
    expect(setRoda(s, "Inventada", 5)).toBe(s);
  });
  it("estado antigo (sem os campos novos) continua válido e backup sobrevive ao ciclo", () => {
    const antigo = { profile: {}, history: {}, custom: {}, goals: [], xp: 0, voice: false };
    const p = parseState(antigo);
    expect(p?.favoritos).toEqual([]);
    expect(p?.roda).toEqual({});
    const s = setRoda(toggleFavorito(emptyState(), "mifflin"), "Sono", 7);
    const back = parseBackup(exportBackup(s, {}));
    expect(back && "state" in back ? back.state.roda.Sono : null).toBe(7);
  });
  it("rejeita roda com nota fora da faixa", () => {
    expect(parseState({ ...emptyState(), roda: { Corpo: 11 } })).toBeNull();
    expect(parseState({ ...emptyState(), favoritos: ["a".repeat(41)] })).toBeNull();
  });
});
