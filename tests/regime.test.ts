import { describe, expect, it } from "vitest";
import { aplicarRegime, ehRegime, regimeDoCabecalho, H_REGIME } from "@/lib/regime";
import type { ConselhoServidor, Voz } from "@/lib/conselho";

const v = (m: string) => ({ rotulo: m, cfg: { base: "https://x", model: m }, key: "k".repeat(10), p: "groq", m }) as unknown as Voz;
const base = (): ConselhoServidor => { const j = v("juiz"); return { vozes: [j, v("a"), v("b")], juiz: j, sempre: false, debate: false, reservas: [v("r")], rotear: true }; };

describe("regimes de raciocínio", () => {
  it("rápido: só o juiz responde, sem reunir nem debater", () => {
    const c = aplicarRegime(base(), "rapido");
    expect(c.vozes).toEqual([c.juiz]);
    expect(c.sempre).toBe(false);
    expect(c.debate).toBe(false);
  });
  it("inteligente devolve o conselho como está", () => {
    const b = base();
    expect(aplicarRegime(b, "inteligente")).toBe(b);
  });
  it("conselho reúne sempre, sem debate, e roteia por tarefa", () => {
    const c = aplicarRegime(base(), "conselho");
    expect(c).toMatchObject({ sempre: true, debate: false, rotear: true });
    expect(c.vozes).toHaveLength(3);
  });
  it("full power usa todas as vozes com debate e não corta ninguém por roteamento", () => {
    const c = aplicarRegime(base(), "fullpower");
    expect(c).toMatchObject({ sempre: true, debate: true, rotear: false });
    expect(c.vozes).toHaveLength(3);
  });
  it("cabeçalho inválido ou ausente cai em inteligente", () => {
    expect(regimeDoCabecalho(new Headers())).toBe("inteligente");
    expect(regimeDoCabecalho(new Headers({ [H_REGIME]: "hack" }))).toBe("inteligente");
    expect(regimeDoCabecalho(new Headers({ [H_REGIME]: "fullpower" }))).toBe("fullpower");
    expect(ehRegime("rapido")).toBe(true);
  });
});
