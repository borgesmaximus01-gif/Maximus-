import { describe, expect, it } from "vitest";
import { calcularAvancado, normalizar } from "@/lib/matematicaAvancada";

const r = async (t: string) => { const x = await calcularAvancado(t); return x.ok ? x.resultado : `ERRO:${x.motivo}`; };

describe("Math.js (adaptador real): unidades, matrizes, trigonometria", () => {
  it("converte unidades", async () => {
    expect(await r("converta 5 km para m")).toBe("5000 m");
    expect(await r("2 hour to minutes")).toBe("120 minutes");
    expect(await r("100 degF to degC")).toMatch(/^37\.7777777778 degC$/);
  });
  it("matrizes: determinante, inversa, produto", async () => {
    expect(await r("det([1,2;3,4])")).toBe("-2");
    expect(await r("inv([1,2;3,4])")).toBe("[[-2, 1], [1.5, -0.5]]");
    expect(await r("[1,2;3,4] * [5;6]")).toBe("[[17], [39]]");
  });
  it("trigonometria, complexos e estatística", async () => {
    expect(await r("sin(90 deg)")).toBe("1");
    expect(await r("sqrt(-4)")).toBe("2i");
    expect(await r("mean([1,2,3,4])")).toBe("2.5");
    expect(await r("std([2,4,4,4,5,5,7,9])")).toMatch(/^2\.1380899353/);
  });
  it("normaliza o pedido em português", () => {
    expect(normalizar("Converta 5 km para m?")).toBe("5 km to m");
    expect(normalizar("determinante de [1,2;3,4]")).toBe("det([1,2;3,4])");
  });
  it("recusa tentativa de executar código ou mexer no motor", async () => {
    for (const ruim of ["import({a: 1})", "evaluate('1+1')", "createUnit('x')", "parse('1')", "constructor.constructor('return 1')()", "x.__proto__", "a;b[", "1".repeat(400)]) {
      expect((await r(ruim)).startsWith("ERRO:"), ruim).toBe(true);
    }
  });
  it("expressão errada vira erro, não resultado inventado", async () => {
    expect((await r("2 +")).startsWith("ERRO:")).toBe(true);
    expect((await r("5 km to kg")).startsWith("ERRO:")).toBe(true);
  });
});
