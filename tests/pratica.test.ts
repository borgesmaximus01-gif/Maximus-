import { describe, expect, it } from "vitest";
import { TOPICOS, TOPICOS_DA_AULA, agendarSm2, aposResposta, criarRng, estadoNovo, fmt, qualidadeDaSessao, recomendar, registrarAula, somaDiasIso, sortear, vencidos, type Estados } from "../src/lib/pratica";
import { CURSOS } from "../src/lib/aula";

describe("geradores de exercícios", () => {
  it("toda questão tem 4 alternativas únicas, gabarito válido e resolução que contém a resposta", () => {
    for (const t of TOPICOS)
      for (const nivel of [1, 2, 3] as const)
        for (let seed = 1; seed <= 300; seed++) {
          const q = t.gerar(nivel, criarRng(seed));
          const rotulo = `${t.id} n${nivel} #${seed}`;
          expect(q.opcoes, rotulo).toHaveLength(4);
          expect(new Set(q.opcoes).size, `${rotulo}: ${q.opcoes}`).toBe(4);
          expect(q.certa).toBeGreaterThanOrEqual(0);
          expect(q.certa).toBeLessThan(4);
          expect(q.resolucao, rotulo).toContain(q.opcoes[q.certa].replace(/%$/, ""));
          for (const s of [q.enunciado, q.resolucao, ...q.opcoes]) expect(s, rotulo).not.toMatch(/NaN|undefined|Infinity|\[object/);
        }
  });
  it("é determinístico por semente e varia entre sementes", () => {
    expect(sortear("derivadas", 2, 7)).toEqual(sortear("derivadas", 2, 7));
    const vistos = new Set(Array.from({ length: 40 }, (_, i) => sortear("derivadas", 1, i + 1).enunciado));
    expect(vistos.size).toBeGreaterThan(5);
  });
  it("a posição da resposta certa varia", () => {
    const pos = new Set(Array.from({ length: 60 }, (_, i) => sortear("probabilidade", 1, i + 10).certa));
    expect(pos.size).toBe(4);
  });
  it("derivadas: confere contra diferença finita independente", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const q = sortear("derivadas", 1, seed);
      const m = /f\(x\) = (\d*)x\^(\d+), quanto vale f′\((\d+)\)/.exec(q.enunciado)!;
      const a = m[1] === "" ? 1 : Number(m[1]), n = Number(m[2]), x0 = Number(m[3]);
      const f = (x: number) => a * x ** n;
      const h = 1e-5;
      expect(Number(q.opcoes[q.certa])).toBeCloseTo((f(x0 + h) - f(x0 - h)) / (2 * h), 2);
    }
  });
  it("combinatória e Bayes: contas conferidas", () => {
    const q = sortear("discreta", 1, 3);
    const m = /escolhem (\d) pessoas entre (\d+)/.exec(q.enunciado)!;
    const k = Number(m[1]), n = Number(m[2]);
    let c = 1;
    for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
    expect(Number(q.opcoes[q.certa])).toBe(c);
    expect(fmt(0.153846, 1)).toBe("0,2");
  });
});

describe("escada de dificuldade", () => {
  it("dois acertos sobem, um erro desce, com limites 1 e 3", () => {
    let e = estadoNovo();
    e = aposResposta(e, true);
    expect(e.nivel).toBe(1);
    e = aposResposta(e, true);
    expect(e.nivel).toBe(2);
    e = aposResposta(e, false);
    expect(e.nivel).toBe(1);
    e = aposResposta(e, false);
    expect(e.nivel).toBe(1);
    for (let i = 0; i < 10; i++) e = aposResposta(e, true);
    expect(e.nivel).toBe(3);
    expect(e.certas).toBe(12);
    expect(e.total).toBe(14);
  });
});

describe("revisão espaçada SM-2", () => {
  it("intervalos 1, 6 e depois multiplicados pelo fator de facilidade", () => {
    let e = estadoNovo();
    e = agendarSm2(e, 5, "2026-01-01");
    expect([e.rep, e.intervalo, e.proxima]).toEqual([1, 1, "2026-01-02"]);
    e = agendarSm2(e, 5, "2026-01-02");
    expect([e.rep, e.intervalo, e.proxima]).toEqual([2, 6, "2026-01-08"]);
    const ef = e.ef;
    e = agendarSm2(e, 5, "2026-01-08");
    expect(e.intervalo).toBe(Math.round(6 * ef));
    expect(e.ef).toBeGreaterThan(ef);
  });
  it("nota baixa zera a sequência e o fator nunca fica abaixo de 1,3", () => {
    let e = agendarSm2(agendarSm2(estadoNovo(), 5, "2026-01-01"), 5, "2026-01-02");
    e = agendarSm2(e, 1, "2026-01-08");
    expect([e.rep, e.intervalo]).toEqual([0, 1]);
    for (let i = 0; i < 30; i++) e = agendarSm2(e, 0, "2026-02-01");
    expect(e.ef).toBe(1.3);
  });
  it("datas e qualidade da sessão", () => {
    expect(somaDiasIso("2026-12-30", 3)).toBe("2027-01-02");
    expect(qualidadeDaSessao(5, 5)).toBe(5);
    expect(qualidadeDaSessao(3, 5)).toBe(3);
    expect(qualidadeDaSessao(0, 0)).toBe(0);
  });
  it("vencidos e recomendação", () => {
    const es: Estados = { derivadas: { ...estadoNovo(), total: 5, certas: 5, proxima: "2026-01-01" }, matrizes: { ...estadoNovo(), total: 5, certas: 1, proxima: "2026-03-01" } };
    expect(vencidos(es, "2026-02-01")).toEqual(["derivadas"]);
    expect(recomendar(es, "2026-02-01")).toBe("derivadas");
    expect(recomendar(es, "2025-12-01")).toBe("matrizes"); // nada vencido: o mais fraco
    expect(recomendar({}, "2026-02-01")).toBe(TOPICOS[0].id);
  });
  it("concluir uma aula agenda a revisão dos tópicos dela", () => {
    const es = registrarAula({}, "calculo", 80, "2026-05-10");
    expect(es.derivadas.proxima).toBe("2026-05-11");
    expect(registrarAula({}, "calculo", 30, "2026-05-10").derivadas.proxima).toBe("2026-05-10");
    expect(registrarAula({}, "naoexiste", 100, "2026-05-10")).toEqual({});
  });
  it("todo curso mapeado existe e todo tópico mapeado existe", () => {
    const ids = new Set(CURSOS.map((c) => c.id));
    const tops = new Set(TOPICOS.map((t) => t.id));
    for (const [c, ts] of Object.entries(TOPICOS_DA_AULA)) {
      expect(ids.has(c), c).toBe(true);
      for (const t of ts) expect(tops.has(t), t).toBe(true);
    }
  });
});
