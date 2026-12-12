import { beforeEach, describe, expect, it, vi } from "vitest";

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
});

import { acionarEmergencia, emergenciaAtiva, liberarEmergencia } from "@/lib/emergencia";
import { executarOrdem } from "@/lib/organizacao/execucao";
import { novaOrdem, cumprirOrdem } from "@/lib/ordens";
import { emptyState } from "@/lib/store";

describe("botão de emergência", () => {
  it("aciona: trava, limpa conexões e encerra a sessão; liberar destrava", async () => {
    const limpar = vi.fn();
    const sair = vi.fn(async () => ({}));
    expect(emergenciaAtiva()).toBe(false);
    const r = await acionarEmergencia({ agora: () => 123, limparConexoes: limpar, encerrarSessao: sair });
    expect(r.sessaoEncerrada).toBe(true);
    expect(limpar).toHaveBeenCalledOnce();
    expect(emergenciaAtiva()).toBe(true);
    liberarEmergencia();
    expect(emergenciaAtiva()).toBe(false);
  });
  it("sem rede a trava local vale mesmo assim", async () => {
    const r = await acionarEmergencia({ limparConexoes: () => {}, encerrarSessao: async () => { throw new Error("offline"); } });
    expect(r.sessaoEncerrada).toBe(false);
    expect(emergenciaAtiva()).toBe(true);
  });
  it("ordem em execução é bloqueada antes de qualquer chamada de modelo", async () => {
    const cumprir = vi.fn();
    const o = await executarOrdem(novaOrdem("maestro", "escreva um teste simples"), { cumprir, salvar: () => {}, emergencia: () => true });
    expect(o.fase).toBe("bloqueada");
    expect(o.motivoBloqueio).toMatch(/emergência/);
    expect(cumprir).not.toHaveBeenCalled();
  });
  it("cumprirOrdem recusa com a emergência acionada e não chama a rede", async () => {
    await acionarEmergencia({ limparConexoes: () => {}, encerrarSessao: async () => ({}) });
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    await expect(cumprirOrdem("maestro", "oi", emptyState(), "2026-12-12", 600)).rejects.toThrow(/emergência/);
    expect(f).not.toHaveBeenCalled();
  });
});
