import { describe, expect, it } from "vitest";
import { CATALOGO_MODELOS, SaudeModelos, classeDoStatus, esforcoDe, extraDoEsforco, perfilDe, rotear, type Provedor } from "@/lib/nucleo/modelos";
import { chavesDoPedido } from "@/lib/nucleo/llm";
import { H_CONSELHO } from "@/lib/conselho";

const todos = new Set<Provedor>(["groq", "openrouter", "nvidia", "gemini"]);
const ids = (r: ReturnType<typeof rotear>) => r.cadeia.map((c) => c.perfil.id);

describe("roteador de modelos", () => {
  it("tarefa pesada vai para o GPT-OSS 120B; tarefa leve para o GPT-OSS 20B", () => {
    const pesada = rotear({ papel: "planejar", complexidade: 0.8, provedores: todos });
    const leve = rotear({ papel: "classificar", complexidade: 0.1, provedores: todos });
    expect(pesada.cadeia[0].perfil.modelo).toBe("openai/gpt-oss-120b");
    expect(leve.cadeia[0].perfil.modelo).toBe("openai/gpt-oss-20b");
    expect(pesada.esforco).toBe("high");
    expect(leve.esforco).toBe("low");
  });
  it("sem a chave do Groq, a reserva do mesmo modelo (OpenRouter/NVIDIA) assume; sem chave nenhuma, nada", () => {
    const r = rotear({ papel: "executar", complexidade: 0.7, provedores: new Set<Provedor>(["openrouter", "nvidia"]) });
    expect(r.cadeia.length).toBeGreaterThan(1);
    expect(r.cadeia.every((c) => c.perfil.provedor !== "groq")).toBe(true);
    expect(rotear({ papel: "executar", complexidade: 0.7, provedores: new Set() }).cadeia).toEqual([]);
  });
  it("modelo pago só entra com aprovação de custo e nunca no orçamento grátis", () => {
    const so = new Set<Provedor>(["gateway"]);
    const semAprovar = rotear({ papel: "planejar", complexidade: 0.8, provedores: so });
    expect(semAprovar.cadeia).toEqual([]);
    expect(semAprovar.descartados.some((d) => /cobra/.test(d.motivo))).toBe(true);
    expect(rotear({ papel: "planejar", complexidade: 0.8, provedores: so, permitirPago: true }).cadeia[0].perfil.provedor).toBe("gateway");
    expect(rotear({ papel: "planejar", complexidade: 0.8, provedores: so, permitirPago: true, orcamento: "gratis" }).cadeia).toEqual([]);
  });
  it("exige uso de ferramentas quando pedido e respeita o tamanho do contexto", () => {
    const r = rotear({ papel: "executar", complexidade: 0.6, provedores: todos, precisaFerramentas: true });
    expect(r.cadeia.every((c) => c.perfil.ferramentas)).toBe(true);
    const grande = rotear({ papel: "executar", complexidade: 0.6, provedores: todos, contextoTokens: 300_000 });
    expect(ids(grande)).toEqual(["gemini|gemini-flash-latest"]);
  });
  it("o disjuntor tira da rota o modelo que falhou e o devolve depois do prazo", () => {
    const saude = new SaudeModelos();
    const t0 = 1_000_000;
    const alvo = "groq|openai/gpt-oss-120b";
    saude.registrar(alvo, { ok: false, status: 429, agora: t0 });
    const r = rotear({ papel: "planejar", complexidade: 0.8, provedores: todos, saude, agora: t0 + 1000 });
    expect(ids(r)).not.toContain(alvo);
    expect(r.descartados.find((d) => d.id === alvo)?.motivo).toMatch(/limite/);
    expect(ids(rotear({ papel: "planejar", complexidade: 0.8, provedores: todos, saude, agora: t0 + 61_000 }))).toContain(alvo);
    // falhas seguidas alongam a pausa (60 s, 120 s, 240 s...); um sucesso zera
    saude.registrar(alvo, { ok: false, status: 429, agora: t0 + 61_000 });
    expect(saude.disponivel(alvo, t0 + 61_000 + 100_000)).toBe(false);
    expect(saude.disponivel(alvo, t0 + 61_000 + 121_000)).toBe(true);
    saude.registrar(alvo, { ok: false, status: 429, agora: t0 + 200_000 });
    expect(saude.disponivel(alvo, t0 + 200_000 + 200_000)).toBe(false);
    expect(saude.disponivel(alvo, t0 + 200_000 + 241_000)).toBe(true);
    saude.registrar(alvo, { ok: true, ms: 800, agora: t0 + 500_000 });
    expect(saude.estado(alvo, t0 + 500_001).aberto).toBe(false);
  });
  it("chave recusada e modelo inexistente demoram mais para voltar que uma queda passageira", () => {
    const s = new SaudeModelos();
    s.registrar("a", { ok: false, status: 401, agora: 0 });
    s.registrar("b", { ok: false, status: 503, agora: 0 });
    expect(s.estado("a", 0).volta! > s.estado("b", 0).volta!).toBe(true);
    expect(classeDoStatus(404)).toBe("modelo");
  });
  it("os ajustes aprendidos dos traces mudam a ordem", () => {
    const base = rotear({ papel: "planejar", complexidade: 0.8, provedores: todos });
    const primeiro = base.cadeia[0].perfil.id;
    const r = rotear({ papel: "planejar", complexidade: 0.8, provedores: todos, ajustes: { [primeiro]: -0.5 } });
    expect(r.cadeia[0].perfil.id).not.toBe(primeiro);
  });
  it("latência medida pesa mais que a estimada", () => {
    const saude = new SaudeModelos();
    for (let i = 0; i < 4; i++) saude.registrar("groq|openai/gpt-oss-20b", { ok: true, ms: 29_000, agora: i });
    const lento = rotear({ papel: "classificar", complexidade: 0.1, provedores: todos, saude, agora: 10 });
    expect(lento.cadeia[0].perfil.id).not.toBe("groq|openai/gpt-oss-20b");
  });
  it("catálogo: GPT-OSS é principal/auxiliar, ids únicos, e o esforço de raciocínio segue o formato de cada provedor", () => {
    expect(new Set(CATALOGO_MODELOS.map((m) => m.id)).size).toBe(CATALOGO_MODELOS.length);
    expect(perfilDe("groq", "openai/gpt-oss-120b")?.funcao).toBe("principal");
    expect(perfilDe("groq", "openai/gpt-oss-20b")?.funcao).toBe("auxiliar");
    expect(extraDoEsforco(perfilDe("groq", "openai/gpt-oss-120b")!, "medium")).toEqual({ reasoning_effort: "medium" });
    expect(extraDoEsforco(perfilDe("openrouter", "openai/gpt-oss-120b:free")!, "high")).toEqual({ reasoning: { effort: "high" } });
    expect(extraDoEsforco(perfilDe("groq", "llama-3.3-70b-versatile")!, "high")).toEqual({});
    expect(esforcoDe(0.9, "verificar")).toBe("low");
  });
  it("lê as chaves por provedor do cabeçalho do conselho e do ambiente", () => {
    const h = new Headers({ [H_CONSELHO]: JSON.stringify({ k: { groq: "gsk_chavefalsa1234", openrouter: "sk-or-chavefalsa1234" }, m: [["groq", "openai/gpt-oss-120b"], ["openrouter", "openai/gpt-oss-120b:free"]], j: ["groq", "openai/gpt-oss-120b"], s: 0 }) });
    const { chaves, invalido } = chavesDoPedido(h, { AI_GATEWAY_API_KEY: "gw-chavefalsa1234" });
    expect(invalido).toBe(false);
    expect(Object.keys(chaves).sort()).toEqual(["gateway", "groq", "openrouter"]);
    expect(chavesDoPedido(new Headers({ [H_CONSELHO]: "{lixo" }), {}).invalido).toBe(true);
  });
});
