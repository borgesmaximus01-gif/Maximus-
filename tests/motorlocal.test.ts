import { afterEach, describe, expect, it, vi } from "vitest";
import { saudeMotor, testarNoMotor } from "@/lib/motorLocal";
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
  it("a CSP libera o motor local e nenhum outro endereço novo", () => {
    const csp = readFileSync("src/proxy.ts", "utf8");
    expect(csp).toContain("http://127.0.0.1:47810");
    expect(csp).not.toMatch(/connect-src[^`"]*\*\s/);
  });
});
