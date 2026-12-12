import { afterEach, describe, expect, it, vi } from "vitest";
import { PROVEDORES, avisoDoErro, cabecalhosCerebro, cerebroDosCabecalhos, ErroProvedor, lerCerebro, removerCerebro, salvarCerebro } from "@/lib/cerebroia";

function lsFalso() {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
  return m;
}
afterEach(() => vi.unstubAllGlobals());

describe("Cérebro de IA (cliente)", () => {
  it("salva, lê, vira cabeçalhos e remove", () => {
    lsFalso();
    expect(lerCerebro()).toBeNull();
    expect(cabecalhosCerebro()).toEqual({});
    expect(salvarCerebro({ provedor: "gemini", modelo: "gemini-flash-latest", chave: "AIzaSy-chave-de-teste" })).toBe(true);
    expect(lerCerebro()?.provedor).toBe("gemini");
    expect(cabecalhosCerebro()).toEqual({ "x-maximus-ia": "gemini", "x-maximus-modelo": "gemini-flash-latest", "x-maximus-chave": "AIzaSy-chave-de-teste" });
    removerCerebro();
    expect(lerCerebro()).toBeNull();
  });
  it("recusa dados fora do formato e ignora lixo guardado", () => {
    const m = lsFalso();
    expect(salvarCerebro({ provedor: "groq", modelo: "x y", chave: "chave-valida-123" })).toBe(false);
    expect(salvarCerebro({ provedor: "groq", modelo: "ok", chave: "curta" })).toBe(false);
    expect(salvarCerebro({ provedor: "evil" as never, modelo: "ok", chave: "chave-valida-123" })).toBe(false);
    m.set("maximus.cerebro.v1", '{"provedor":"groq","extra":1}');
    expect(lerCerebro()).toBeNull();
  });
  it("não entra no backup: a chave de armazenamento é separada da das conexões", async () => {
    const { lerConexoes } = await import("@/lib/conexoes");
    const m = lsFalso();
    salvarCerebro({ provedor: "groq", modelo: "ok", chave: "chave-valida-123" });
    expect([...m.keys()]).toEqual(["maximus.cerebro.v1"]);
    expect(JSON.stringify(lerConexoes())).not.toContain("chave-valida-123");
  });
});

describe("Cérebro de IA (servidor)", () => {
  const h = (o: Record<string, string>) => new Headers(o);
  it("sem cabeçalhos: null; completos: endereço fixo do provedor", () => {
    expect(cerebroDosCabecalhos(h({}))).toBeNull();
    const r = cerebroDosCabecalhos(h({ "x-maximus-ia": "openrouter", "x-maximus-modelo": "meta-llama/llama-3.3-70b-instruct:free", "x-maximus-chave": "sk-or-v1-abcdef" }));
    expect(r).toMatchObject({ base: PROVEDORES.openrouter.base, model: "meta-llama/llama-3.3-70b-instruct:free", key: "sk-or-v1-abcdef" });
  });
  it("parcial ou estranho: inválido", () => {
    expect(cerebroDosCabecalhos(h({ "x-maximus-chave": "sk-or-v1-abcdef" }))).toBe("invalido");
    expect(cerebroDosCabecalhos(h({ "x-maximus-ia": "constructor", "x-maximus-modelo": "a", "x-maximus-chave": "12345678" }))).toBe("invalido");
  });
  it("avisos explicam o erro sem expor nada", () => {
    expect(avisoDoErro(new ErroProvedor(401))).toMatch(/chave/);
    expect(avisoDoErro(new ErroProvedor(429))).toMatch(/limite/);
    expect(avisoDoErro(new ErroProvedor(503))).toMatch(/fora do ar/);
    expect(avisoDoErro(new Error("x"))).toMatch(/Não consegui/);
  });
});

describe("catálogo de modelos", () => {
  it("o Nemotron 3 Ultra é o principal e o padrão do OpenRouter e da NVIDIA; há modelos de 1T", async () => {
    const { PROVEDORES } = await import("@/lib/cerebroia");
    expect(PROVEDORES.openrouter.modelo).toBe("nvidia/nemotron-3-ultra-550b-a55b:free");
    expect(PROVEDORES.nvidia.modelo).toBe("nvidia/nemotron-3-ultra-550b-a55b");
    for (const p of Object.values(PROVEDORES)) {
      expect(p.sugestoes.filter((s) => "principal" in s && s.principal)).toHaveLength(1);
      expect(p.sugestoes[0].id).toBe(p.modelo);
      for (const s of p.sugestoes) expect(s.id).toMatch(/^[A-Za-z0-9@._:/-]{1,80}$/);
    }
    const todos = [...PROVEDORES.openrouter.sugestoes, ...PROVEDORES.nvidia.sugestoes];
    expect(todos.some((s) => /^1T/.test(s.params))).toBe(true);
  });
});
