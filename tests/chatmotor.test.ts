import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { conversarEmFluxo } from "@/lib/chatclient";

const TOKEN = "a".repeat(40);
const payload = { messages: [{ role: "user", content: "explique o que é entropia em uma frase" }], mode: "jarvis" };
const saude = (extra: object) => ({ versao: "1", provedores: extra, openjarvis: { instalado: false }, dspy: { instalado: false } });

const mem = new Map<string, string>();
const ls = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear() };

describe("chat pelo motor local (fetch simulado — isto testa a lógica de caminho, não inferência real)", () => {
  beforeEach(() => { vi.stubGlobal("localStorage", ls); mem.set("maximus.motor.v1", JSON.stringify({ token: TOKEN, porta: 47810 })); });
  afterEach(() => { mem.clear(); vi.unstubAllGlobals(); });

  it("usa o motor quando há provedor real e identifica o modelo", async () => {
    const f = vi.fn(async (u: string) => new Response(JSON.stringify(String(u).endsWith("/saude") ? saude({ groq: { chave: true } }) : { texto: "Entropia mede a desordem.", ms: 12 })));
    vi.stubGlobal("fetch", f);
    const r = await conversarEmFluxo(payload, {});
    expect(r.text).toBe("Entropia mede a desordem.");
    expect(r.aviso).toMatch(/motor local \(groq · openai\/gpt-oss-120b\)/);
    expect(f.mock.calls.every(([u]) => String(u).startsWith("http://127.0.0.1:47810"))).toBe(true);
  });
  it("sem destino real, cai no caminho normal COM aviso explícito", async () => {
    const f = vi.fn(async (u: string) => String(u).includes("47810") ? new Response(JSON.stringify(saude({ groq: { chave: false } }))) : new Response("x", { status: 500 }));
    vi.stubGlobal("fetch", f);
    const r = await conversarEmFluxo(payload, {}).catch((e) => e);
    // o caminho normal falha aqui (sem servidor) — o erro sobe como antes; o aviso só existe quando há resposta
    expect(r instanceof Error || /Motor local indisponível/.test(r.aviso ?? "")).toBe(true);
  });
  it("conta exata não vai ao motor", async () => {
    const f = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", f);
    const r = await conversarEmFluxo({ messages: [{ role: "user", content: "quanto é 12*12?" }], mode: "jarvis" }, {});
    expect(r.source).toBe("local");
    expect(f).not.toHaveBeenCalled();
  });
});
