import { describe, expect, it } from "vitest";
import { amostrar, compilar, faixaY, validar } from "@/lib/aula/grafico";

describe("gráficos da lousa", () => {
  it("calcula expressões com precedência, potência, funções e multiplicação implícita", () => {
    const v = (e: string, x = 0) => compilar(e)!(x);
    expect(v("2+3*4")).toBe(14);
    expect(v("x^2", 3)).toBe(9);
    expect(v("-x^2", 3)).toBe(-9);
    expect(v("2^3^2")).toBe(512);
    expect(v("2x+1", 3)).toBe(7);
    expect(v("3(x+1)", 1)).toBe(6);
    expect(v("6x − 9", 3)).toBe(9);
    expect(v("x²", 4)).toBe(16);
    expect(v("sen(pi/2)")).toBeCloseTo(1);
    expect(v("sqrt(16)")).toBe(4);
    expect(v("2^-1")).toBe(0.5);
  });
  it("recusa o que não é matemática, sem executar nada", () => {
    for (const e of ["process.exit()", "x; alert(1)", "constructor", "__proto__", "foo(x)", "(", "1+", "x".repeat(200), "sin x"]) expect(compilar(e), e).toBeNull();
  });
  it("corta a curva nas assíntotas e nos valores inválidos", () => {
    const segs = amostrar(compilar("1/x")!, [-2, 2], [-5, 5]);
    expect(segs.length).toBeGreaterThanOrEqual(2);
    for (const s of segs) expect(s.every((p) => Math.abs(p.y) < 1e6)).toBe(true);
    expect(amostrar(compilar("sqrt(x)")!, [-2, 2], [-2, 2]).every((s) => s.every((p) => p.x >= 0))).toBe(true);
  });
  it("faixa vertical ignora assíntotas e valida o gráfico", () => {
    const [lo, hi] = faixaY([compilar("tan(x)")!], [-1.5, 1.5]);
    expect(hi - lo).toBeLessThan(1e5);
    expect(validar({ curvas: [{ expr: "x^2" }], x: [-1, 1] })).toBeNull();
    expect(validar({ curvas: [{ expr: "evil()" }], x: [-1, 1] })).toContain("inválida");
    expect(validar({ curvas: [], x: [-1, 1] })).not.toBeNull();
  });
});
