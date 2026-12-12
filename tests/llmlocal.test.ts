import { afterEach, describe, expect, it, vi } from "vitest";
import { MODELOS_LOCAIS, lerLocal, removerLocal, salvarLocal, webgpuSuportado } from "@/lib/llmlocal";
import { conversarNoNavegador } from "@/lib/chatlocal";

function lsFalso() {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
  return m;
}
afterEach(() => vi.unstubAllGlobals());

const payload = (content: string, extra = {}) => ({ mode: "jarvis", messages: [{ role: "user", content }], ...extra });
const cfg = { modelo: MODELOS_LOCAIS[0].id };

describe("IA no navegador: configuração", () => {
  it("salva só modelos da lista; lixo guardado é ignorado", () => {
    const m = lsFalso();
    expect(lerLocal()).toBeNull();
    expect(salvarLocal(MODELOS_LOCAIS[1].id)).toBe(true);
    expect(lerLocal()?.modelo).toBe(MODELOS_LOCAIS[1].id);
    expect(salvarLocal("qualquer/coisa" as never)).toBe(false);
    m.set("maximus.cerebrolocal.v1", '{"modelo":"http://evil"}');
    expect(lerLocal()).toBeNull();
    removerLocal();
    expect(m.size).toBe(0);
  });
  it("detecta WebGPU", () => {
    vi.stubGlobal("navigator", {});
    expect(webgpuSuportado()).toBe(false);
    vi.stubGlobal("navigator", { gpu: {} });
    expect(webgpuSuportado()).toBe(true);
  });
});

describe("IA no navegador: as mesmas regras de entrada do servidor", () => {
  it("crise e conta exata são resolvidas localmente, sem tocar no modelo", async () => {
    // Sem WebGPU o modelo nem poderia carregar: se tocasse nele, o resultado teria aviso.
    vi.stubGlobal("navigator", {});
    const crise = await conversarNoNavegador(payload("quero me matar"), cfg, {});
    expect(crise).toMatchObject({ source: "local", flag: "crise" });
    expect(crise.aviso).toBeUndefined();
    const conta = await conversarNoNavegador(payload("8 vezes 7"), cfg, {});
    expect(conta.text).toContain("56");
    expect(conta.aviso).toBeUndefined();
  });
  it("sem WebGPU, cai para o cérebro local e explica o motivo", async () => {
    vi.stubGlobal("navigator", {});
    const r = await conversarNoNavegador(payload("Por que o céu é azul?"), cfg, {});
    expect(r.source).toBe("local");
    expect(r.aviso).toMatch(/WebGPU/);
  });
  it("recusa requisição fora do schema (papel system, última mensagem do assistente)", async () => {
    await expect(conversarNoNavegador({ mode: "jarvis", messages: [{ role: "system", content: "x" }] }, cfg, {})).rejects.toThrow();
    await expect(conversarNoNavegador({ mode: "jarvis", messages: [{ role: "assistant", content: "x" }] }, cfg, {})).rejects.toThrow();
  });
});
