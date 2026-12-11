import { describe, expect, it } from "vitest";
import * as c from "@/lib/calc";

describe("calculadoras", () => {
  it("IMC", () => {
    expect(c.imc(80, 180)).toEqual({ valor: 24.7, faixa: "peso adequado" });
    expect(c.imc(100, 170).faixa).toBe("obesidade");
  });
  it("TMB Mifflin-St Jeor", () => {
    expect(c.tmb({ pesoKg: 80, alturaCm: 180, idade: 30, sexo: "m" })).toBe(1780);
    expect(c.tmb({ pesoKg: 60, alturaCm: 165, idade: 30, sexo: "f" })).toBe(1320);
  });
  it("macros respeitam as calorias", () => {
    const m = c.macros(80, 2600, "perder");
    expect(m.kcal).toBe(2080);
    expect(m.proteina).toBe(160);
    expect(m.carbo * 4 + m.proteina * 4 + m.gordura * 9).toBeLessThanOrEqual(m.kcal + 4);
    expect(m.carbo).toBeGreaterThanOrEqual(0);
  });
  it("1RM (Epley) e reserva", () => {
    expect(c.umRm(100, 5)).toBe(116.7);
    expect(c.umRm(100, 1)).toBe(100);
    expect(c.reservaEmergencia(3000)).toBe(18000);
  });
  it("orçamento 50/30/20 soma a renda", () => {
    const o = c.orcamento503020(5000);
    expect(o.essenciais + o.desejos + o.futuro).toBe(5000);
  });
  it("meses para meta, sem laço infinito", () => {
    expect(c.mesesParaMeta(12000, 1000)).toBe(12);
    expect(c.mesesParaMeta(1000, 0)).toBe(Infinity);
    expect(c.mesesParaMeta(1e12, 1, 0.001)).toBeLessThanOrEqual(1200);
  });
});
