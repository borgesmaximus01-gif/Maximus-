import { describe, expect, it } from "vitest";
import { CURSOS } from "@/lib/aula";
import { depoisDaExposicao, perguntasDoCurso, sinteseDoCurso } from "@/lib/aula/fases";

describe("método da aula: exposição, síntese, depois perguntas", () => {
  it("toda pergunta do curso é reservada à avaliação, na ordem dos passos", () => {
    for (const c of CURSOS) {
      const ps = perguntasDoCurso(c);
      expect(ps.length).toBe(c.passos.filter((p) => p.pergunta).length);
      expect(ps.map((x) => x.passo)).toEqual([...ps.map((x) => x.passo)].sort((a, b) => a - b));
      expect(depoisDaExposicao(c)).toBe(ps.length ? "avaliacao" : "fim");
    }
  });
  it("a síntese cobre todos os passos e preserva fórmulas", () => {
    const c = CURSOS.find((x) => x.passos.some((p) => p.quadro.some((l) => l.startsWith("ƒ "))))!;
    const s = sinteseDoCurso(c);
    expect(s).toHaveLength(c.passos.length);
    expect(s.some((i) => i.pontos.some((p) => p.formula))).toBe(true);
  });
});

import { validar } from "@/lib/aula/grafico";
describe("gráficos dos cursos", () => {
  it("todo gráfico declarado num curso é válido", () => {
    let n = 0;
    for (const c of CURSOS) for (const p of c.passos) if (p.grafico) { n++; expect(validar(p.grafico), `${c.id}/${p.titulo}`).toBeNull(); }
    expect(n).toBeGreaterThan(0);
  });
});
