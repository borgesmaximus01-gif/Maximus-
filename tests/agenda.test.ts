import { describe, expect, it } from "vitest";
import { addTask, atrasadas, conflitos, doDia, horarioLivre, moveTask, proxima, removeTask, semana, toggleTask } from "@/lib/agenda";
import { CURSOS, CURSO_MAP, buscarCurso, embaralhar, notaFinal } from "@/lib/aula";
import { emptyState, concluirAula, parseState } from "@/lib/store";
import { AGENTS, AGENT_IDS, isAgent } from "@/lib/agents";

const D = "2026-12-10";
const base = () => emptyState();

describe("agenda", () => {
  it("adiciona, ordena por hora e limita o texto", () => {
    let s = base();
    s = addTask(s, { texto: "  Treino  ", data: D, hora: "18:00", dur: 60 });
    s = addTask(s, { texto: "Café", data: D, hora: "08:00" });
    s = addTask(s, { texto: "x".repeat(200), data: D });
    expect(doDia(s, D).map((t) => t.texto.slice(0, 6))).toEqual(["Café", "Treino", "xxxxxx"]);
    expect(s.tarefas[2].texto.length).toBe(90);
  });
  it("ignora texto vazio e respeita o teto de 300", () => {
    let s = addTask(base(), { texto: "   ", data: D });
    expect(s.tarefas).toHaveLength(0);
    for (let i = 0; i < 305; i++) s = addTask(s, { texto: `t${i}`, data: D });
    expect(s.tarefas).toHaveLength(300);
  });
  it("concluir dá XP e reabrir devolve; remover concluída tira o XP", () => {
    let s = addTask(base(), { texto: "a", data: D });
    const id = s.tarefas[0].id;
    s = toggleTask(s, id);
    expect(s.xp).toBe(15);
    s = removeTask(s, id);
    expect(s.xp).toBe(0);
    expect(s.tarefas).toHaveLength(0);
  });
  it("detecta conflitos só entre tarefas abertas que se sobrepõem", () => {
    let s = base();
    s = addTask(s, { texto: "A", data: D, hora: "10:00", dur: 60 });
    s = addTask(s, { texto: "B", data: D, hora: "10:30", dur: 30 });
    s = addTask(s, { texto: "C", data: D, hora: "11:00", dur: 30 });
    expect(conflitos(s, D)).toHaveLength(1);
    s = toggleTask(s, s.tarefas[1].id);
    expect(conflitos(s, D)).toHaveLength(0);
  });
  it("acha o primeiro horário livre", () => {
    let s = base();
    s = addTask(s, { texto: "A", data: D, hora: "07:00", dur: 60 });
    s = addTask(s, { texto: "B", data: D, hora: "08:00", dur: 30 });
    expect(horarioLivre(s, D, 30)).toBe("08:30");
    expect(horarioLivre(s, D, 30, 12 * 60)).toBe("12:00");
    expect(horarioLivre(s, D, 30, 21 * 60 + 45)).toBeNull();
  });
  it("atrasadas, próxima e semana", () => {
    let s = base();
    s = addTask(s, { texto: "velha", data: "2026-12-08" });
    s = addTask(s, { texto: "hoje cedo", data: D, hora: "08:00", dur: 30 });
    s = addTask(s, { texto: "hoje tarde", data: D, hora: "16:00", dur: 30 });
    expect(atrasadas(s, D).map((t) => t.texto)).toEqual(["velha"]);
    expect(proxima(s, D, 9 * 60)?.texto).toBe("hoje tarde");
    expect(semana(s, D)).toHaveLength(7);
    expect(semana(s, D)[0]).toMatchObject({ total: 2, feitas: 0 });
    s = moveTask(s, s.tarefas[0].id, D);
    expect(atrasadas(s, D)).toHaveLength(0);
  });
  it("o estado com tarefas passa no schema e rejeita lixo", () => {
    const s = addTask(base(), { texto: "ok", data: D, hora: "09:00", dur: 20 });
    expect(parseState(JSON.parse(JSON.stringify(s)))).not.toBeNull();
    const ruim = JSON.parse(JSON.stringify(s));
    ruim.tarefas[0].data = "amanhã";
    expect(parseState(ruim)).toBeNull();
    const extra = JSON.parse(JSON.stringify(s));
    extra.tarefas[0].__proto__x = 1;
    expect(parseState(extra)).toBeNull();
  });
});

describe("aulas", () => {
  it("todo curso é consistente: 5 passos, resposta certa existe, fala não vazia", () => {
    expect(CURSOS.length).toBeGreaterThanOrEqual(6);
    for (const c of CURSOS) {
      expect(CURSO_MAP[c.id]).toBe(c);
      expect(c.passos.length).toBeGreaterThanOrEqual(4);
      expect(isAgent(c.professor)).toBe(true);
      for (const p of c.passos) {
        expect(p.fala.length).toBeGreaterThan(40);
        expect(p.quadro.length).toBeGreaterThanOrEqual(2);
        expect(p.pergunta!.opcoes.length).toBeGreaterThanOrEqual(3);
        expect(p.pergunta!.certa).toBeGreaterThanOrEqual(0);
        expect(p.pergunta!.certa).toBeLessThan(p.pergunta!.opcoes.length);
        expect(p.pergunta!.porque.length).toBeGreaterThan(20);
      }
    }
  });
  it("embaralhar preserva a resposta certa", () => {
    for (const c of CURSOS)
      for (const p of c.passos)
        for (let seed = 1; seed < 20; seed++) {
          const q = p.pergunta;
          if (!q) continue;
          const e = embaralhar(q, seed);
          expect([...e.opcoes].sort()).toEqual([...q.opcoes].sort());
          expect(e.opcoes[e.certa]).toBe(q.opcoes[q.certa]);
        }
  });
  it("busca de curso por assunto", () => {
    expect(buscarCurso("quero dormir melhor")?.id).toBe("sono");
    expect(buscarCurso("como estudar para a prova")?.id).toBe("memoria");
    expect(buscarCurso("xyzzy")).toBeNull();
  });
  it("nota e XP: 20 na primeira vez, 5 ao melhorar, nada ao repetir ou piorar", () => {
    expect(notaFinal(3, 5)).toBe(60);
    expect(notaFinal(0, 0)).toBe(0);
    let s = concluirAula(base(), "sono", 60);
    expect(s.xp).toBe(20);
    s = concluirAula(s, "sono", 60);
    expect(s.xp).toBe(20);
    s = concluirAula(s, "sono", 40);
    expect(s.aulas.sono).toBe(60);
    s = concluirAula(s, "sono", 100);
    expect(s.xp).toBe(25);
    expect(concluirAula(s, "../x", 100)).toBe(s);
  });
});

describe("agentes", () => {
  it("lista fechada, com Max e sem ids perigosos", () => {
    expect(AGENT_IDS).toContain("max");
    expect(AGENT_IDS.length).toBeGreaterThanOrEqual(20);
    for (const id of AGENT_IDS) {
      expect(id).toMatch(/^[a-z]{2,20}$/);
      expect(AGENTS[id].mission.length).toBeGreaterThan(20);
    }
    expect(isAgent("__proto__")).toBe(false);
    expect(isAgent("constructor")).toBe(false);
  });
});
