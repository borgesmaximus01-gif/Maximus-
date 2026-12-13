import { describe, expect, it } from "vitest";
import { REGISTRO, NAO_IDENTIFICADOS, disponibilidade } from "@/lib/registroModelos";
import { PREFERIDOS } from "@/lib/conselho";

describe("registro de modelos", () => {
  it("ids são únicos e todo acesso tem provedor e modelo", () => {
    expect(new Set(REGISTRO.map((r) => r.id)).size).toBe(REGISTRO.length);
    for (const r of REGISTRO) { expect(r.acessos.length).toBeGreaterThan(0); expect(r.fonte.length).toBeGreaterThan(5); }
  });
  it("os modelos pedidos estão lá com tamanho correto", () => {
    const por = Object.fromEntries(REGISTRO.map((r) => [r.id, r]));
    expect(por["nemotron-3-ultra"].totalB).toBe(550);
    expect(por["gpt-oss-120b"].totalB).toBe(120);
    expect(por["gpt-oss-20b"].totalB).toBe(20);
    expect(REGISTRO.filter((r) => (r.totalB ?? 0) >= 1000 || ["ling", "deepseek", "kimi"].includes(r.familia)).length).toBeGreaterThanOrEqual(3);
  });
  it("nada é marcado como medido sem avaliação real", () => {
    expect(REGISTRO.every((r) => r.medido === null)).toBe(true);
  });
  it("os acessos de GPT-OSS e Nemotron coincidem com a lista de preferidos do conselho", () => {
    const pref = new Set(PREFERIDOS.map((m) => `${m.p}|${m.m}`));
    for (const id of ["gpt-oss-120b", "nemotron-3-ultra"]) for (const a of REGISTRO.find((r) => r.id === id)!.acessos.slice(0, 1)) expect(pref.has(`${a.p}|${a.m}`)).toBe(true);
  });
  it("disponibilidade só olha chaves do ambiente e lista o que falta", () => {
    const sem = disponibilidade({});
    expect(sem.every((d) => !d.chamavel)).toBe(true);
    expect(sem.find((d) => d.id === "gpt-oss-120b")!.falta).toContain("GROQ_API_KEY");
    const com = disponibilidade({ GROQ_API_KEY: "x".repeat(20) });
    expect(com.find((d) => d.id === "gpt-oss-120b")).toMatchObject({ chamavel: true, por: { p: "groq" } });
    expect(com.find((d) => d.id === "kimi-k2")!.chamavel).toBe(false);
  });
  it("o modelo de ~145B segue não identificado", () => {
    expect(NAO_IDENTIFICADOS[0].situacao).toMatch(/não identificado/);
  });
});
