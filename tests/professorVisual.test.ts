import { describe, expect, it } from "vitest";
import { abertura, aberturaBoca, aparencia, olhar, respiracao } from "@/lib/professorVisual";

describe("professor 3D: funções puras de aparência e animação", () => {
  it("o mesmo professor tem sempre a mesma aparência e professores diferentes variam", () => {
    expect(aparencia("constantino")).toEqual(aparencia("constantino"));
    const ids = ["constantino", "aurelio", "legacy", "logos", "yasaf", "rocky", "magno", "solis", "brasao", "knight"];
    const assinaturas = new Set(ids.map((i) => JSON.stringify(aparencia(i))));
    expect(assinaturas.size).toBeGreaterThanOrEqual(7);
  });
  it("cores sempre válidas (hex) e tipos dentro do conjunto", () => {
    for (const id of ["a", "b", "c", "zeta", "x1"]) {
      const a = aparencia(id);
      for (const c of [a.pele, a.cabelo, a.paleto, a.camisa, a.gravata, a.olhos]) expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(["curto", "medio", "longo"]).toContain(a.cabeloTipo);
    }
  });
  it("a boca só abre quando fala e nunca passa de 0..1", () => {
    for (let t = 0; t < 5; t += 0.07) {
      expect(aberturaBoca(t, false)).toBe(0);
      const v = aberturaBoca(t, true);
      expect(v).toBeGreaterThanOrEqual(0.08);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
  it("pisca: olho aberto quase todo o tempo e fecha por instantes", () => {
    let fechado = 0, n = 0;
    for (let t = 0; t < 20; t += 0.01) { n++; const a = abertura(t); expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThanOrEqual(1); if (a < 0.5) fechado++; }
    expect(fechado / n).toBeLessThan(0.1);
    expect(fechado).toBeGreaterThan(0);
    expect(abertura(1.0)).toBe(1);
  });
  it("olhar é limitado e a respiração é pequena", () => {
    expect(Math.abs(olhar(5, -5).yaw)).toBeLessThanOrEqual(0.35);
    expect(Math.abs(olhar(5, -5).pitch)).toBeLessThanOrEqual(0.2);
    expect(olhar(0, 0)).toEqual({ yaw: 0, pitch: -0 });
    for (let t = 0; t < 10; t += 0.3) expect(Math.abs(respiracao(t))).toBeLessThanOrEqual(0.012);
  });
});
