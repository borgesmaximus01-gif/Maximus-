import { afterEach, describe, expect, it, vi } from "vitest";
import { algebraSimbolica, listarNos, rotearNos, saudeMotor, testarNoMotor } from "@/lib/motorLocal";
import { readFileSync } from "node:fs";

const cred = { token: "t".repeat(40), porta: 47810 };
afterEach(() => vi.unstubAllGlobals());
const resp = (corpo: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(corpo), { status }));

describe("cliente do motor local (fetch simulado: prova o cliente, não o motor)", () => {
  it("envia o token só a 127.0.0.1 e valida a forma da resposta", async () => {
    const f = resp({ versao: "1.0", provedores: { groq: { chave: false }, ollama: { alcancavel: false, modelos: [] } }, openjarvis: { instalado: true, versao: "1.0.4", licenca: "Apache-2.0" }, dspy: { instalado: false } });
    vi.stubGlobal("fetch", f);
    const s = await saudeMotor(cred);
    expect(s.openjarvis.licenca).toBe("Apache-2.0");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:47810/saude");
    expect((init.headers as Record<string, string>)["x-maximus-motor"]).toBe(cred.token);
  });
  it("resposta fora do formato e token recusado viram erro, não dado falso", async () => {
    vi.stubGlobal("fetch", resp({ qualquer: 1 }));
    await expect(saudeMotor(cred)).rejects.toThrow(/formato/);
    vi.stubGlobal("fetch", resp({}, 401));
    await expect(testarNoMotor(cred, "ollama", "m")).rejects.toThrow(/Token/);
  });
  it("álgebra simbólica: envia ao endereço certo e valida a resposta", async () => {
    const f = resp({ operacao: "derivar", resultado: "2*x", latex: "2 x", motor: "sympy 1.14.0" });
    vi.stubGlobal("fetch", f);
    const r = await algebraSimbolica(cred, "derivar", "x^2");
    expect(r.resultado).toBe("2*x");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:47810/matematica/simbolica");
    expect(JSON.parse(String(init.body))).toEqual({ operacao: "derivar", expressao: "x^2", variavel: "x" });
  });
  it("nós externos: lista sem valor de chave e roteia com fallback explícito", async () => {
    vi.stubGlobal("fetch", resp({ nos: [{ id: "nvidia", tipo: "api-gratuita", host: "integrate.api.nvidia.com", modelos: ["m"], cota: "c", chave: false, variavel: "NVIDIA_API_KEY" }] }));
    const n = await listarNos(cred);
    expect(n[0].chave).toBe(false);
    const f = resp({ texto: "ok", ms: 5, no: "groq", modelo: "m", tentativas: [{ no: "nvidia", status: 429, motivo: "x" }], fallback: true });
    vi.stubGlobal("fetch", f);
    const r = await rotearNos(cred, [{ no: "nvidia", modelo: "m" }, { no: "groq", modelo: "m" }], [{ role: "user", content: "oi" }], "id1");
    expect(r.fallback).toBe(true);
    expect(r.tentativas?.[0].status).toBe(429);
    const [url] = f.mock.calls[0] as unknown as [string];
    expect(url).toBe("http://127.0.0.1:47810/nos/rotear");
  });
  it("a CSP libera o motor local e nenhum outro endereço novo", () => {
    const csp = readFileSync("src/proxy.ts", "utf8");
    expect(csp).toContain("http://127.0.0.1:47810");
    expect(csp).not.toMatch(/connect-src[^`"]*\*\s/);
  });
});

import { escolherDestino, guardarModelosLocais, modelosLocaisConhecidos, type SaudeMotor } from "@/lib/motorLocal";
const memL = new Map<string, string>();
describe("destino: Ollama como provedor local de primeira classe", () => {
  const s = (p: SaudeMotor["provedores"]): SaudeMotor => ({ versao: "1", provedores: p, openjarvis: { instalado: false }, dspy: { instalado: false } });
  const ambos = s({ groq: { chave: true }, ollama: { alcancavel: true, modelos: ["gpt-oss:20b"], detalhes: [{ nome: "gpt-oss:20b", gb: 13, params: "20.9B", quant: "MXFP4" }] } });
  it("padrão local: Ollama antes da nuvem; preferência nuvem inverte; sem nada, null", () => {
    expect(escolherDestino(ambos)).toEqual({ prov: "ollama", modelo: "gpt-oss:20b" });
    expect(escolherDestino(ambos, "nuvem")).toEqual({ prov: "groq", modelo: "openai/gpt-oss-120b" });
    expect(escolherDestino(s({ ollama: { alcancavel: false, modelos: [] }, groq: { chave: false } }))).toBeNull();
  });
  it("guarda só o inventário confirmado, com tamanho e parâmetros", () => {
    vi.stubGlobal("localStorage", { getItem: (k: string) => memL.get(k) ?? null, setItem: (k: string, v: string) => void memL.set(k, v), removeItem: (k: string) => void memL.delete(k) });
    guardarModelosLocais(ambos);
    expect(modelosLocaisConhecidos()).toEqual([{ prov: "ollama", modelo: "gpt-oss:20b", params: "20.9B", gb: 13 }]);
  });
});
