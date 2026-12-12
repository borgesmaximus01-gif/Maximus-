import { afterEach, describe, expect, it, vi } from "vitest";
import { afinidade, classificarTarefa, ehModeloDeChat, familia, forca, lerCatalogo, melhoresGratis, ordenarPorTarefa, porte } from "@/lib/modelos";
import { escolherAuto, novosModelos, vivosOrdenados, type CatalogoSalvo } from "@/lib/catalogoVivo";
import { baseEChave } from "@/lib/cerebroia";

describe("tarefa da pergunta", () => {
  it.each([
    ["escreva uma função em python que inverta uma lista", "codigo"],
    ["calcule 17 * 23 + 4", "matematica"],
    ["resolva a equação 2x + 3 = 11", "matematica"],
    ["escreva um poema sobre o mar", "criativo"],
    ["oi, tudo bem", "rapido"],
    ["Por que as pessoas procrastinam e o que fazer a respeito?", "geral"],
    ["x".repeat(7000), "longo"],
  ])("%s -> %s", (t, esperado) => expect(classificarTarefa(t)).toBe(esperado));
});

describe("tamanho, força e afinidade (heurística de nome)", () => {
  it("lê o porte do nome ou da família", () => {
    expect(porte("nvidia/nemotron-3-ultra-550b-a55b:free")).toBe(550);
    expect(porte("openai/gpt-oss-120b")).toBe(120);
    expect(porte("inclusionai/ling-2.6-1t:free")).toBe(1000);
    expect(porte("moonshotai/kimi-k3")).toBe(2800);
    expect(porte("modelo-sem-numero")).toBe(30);
  });
  it("modelos que não são de chat ficam de fora", () => {
    for (const id of ["nvidia/nv-embedqa-e5-v5", "whisper-large-v3", "meta-llama/llama-guard-4", "black-forest-labs/flux.1", "@cf/baai/bge-m3"]) {
      expect(ehModeloDeChat(id)).toBe(false);
      expect(forca(id)).toBe(-Infinity);
    }
    expect(ehModeloDeChat("openai/gpt-oss-120b")).toBe(true);
  });
  it("grande e que raciocina vale mais que pequeno", () => {
    expect(forca("nvidia/nemotron-3-ultra-550b-a55b")).toBeGreaterThan(forca("openai/gpt-oss-20b"));
    expect(forca("openai/gpt-oss-20b")).toBeGreaterThan(forca("meta/llama-3.2-3b-instruct"));
  });
  it("cada tarefa puxa o modelo certo para o topo", () => {
    const lista = [{ m: "nvidia/nemotron-3-ultra-550b-a55b" }, { m: "qwen/qwen3-coder:free" }, { m: "openai/gpt-oss-20b" }, { m: "mistral-large-latest" }];
    expect(ordenarPorTarefa(lista, "codigo")[0].m).toBe("qwen/qwen3-coder:free");
    expect(ordenarPorTarefa(lista, "rapido")[0].m).toBe("openai/gpt-oss-20b");
    expect(ordenarPorTarefa(lista, "matematica")[0].m).toBe("nvidia/nemotron-3-ultra-550b-a55b");
    expect(afinidade("x-embed", "geral")).toBe(-Infinity);
  });
  it("família: Nemotron 3 Ultra e Super contam como uma só", () => {
    expect(familia("nvidia/nemotron-3-ultra-550b-a55b:free")).toBe(familia("nvidia/nemotron-3-super-120b-a12b"));
    expect(familia("@cf/openai/gpt-oss-120b")).toBe("gpt-oss");
    expect(familia("moonshotai/kimi-k2:free")).toBe("kimi");
  });
});

describe("catálogo vivo", () => {
  it("OpenRouter: só é grátis quem tem preço zero ou :free", () => {
    const l = lerCatalogo("openrouter", { data: [{ id: "a/b:free", pricing: { prompt: "0", completion: "0" } }, { id: "c/d", pricing: { prompt: "0.000001", completion: "0.000002" } }, { id: "e/f", pricing: { prompt: "0", completion: "0" } }, { id: "x/embed-1", pricing: { prompt: "0", completion: "0" } }, { id: "lixo com espaço" }, null] });
    expect(l.map((m) => [m.id, m.gratis])).toEqual([["a/b:free", true], ["c/d", false], ["e/f", true]]);
    expect(melhoresGratis(l, 5).map((m) => m.id).sort()).toEqual(["a/b:free", "e/f"]);
  });
  it("Gemini tira o prefixo models/, Groq ignora inativos, Mistral só chat, Cloudflare lê result[].name", () => {
    expect(lerCatalogo("gemini", { data: [{ id: "models/gemini-2.5-flash" }, { id: "models/text-embedding-004" }, { id: "models/imagen-3" }] }).map((m) => m.id)).toEqual(["gemini-2.5-flash"]);
    expect(lerCatalogo("groq", { data: [{ id: "openai/gpt-oss-120b", active: true, context_window: 131072 }, { id: "velho", active: false }] })).toEqual([{ id: "openai/gpt-oss-120b", gratis: true, ctx: 131072 }]);
    expect(lerCatalogo("mistral", { data: [{ id: "mistral-large-latest", capabilities: { completion_chat: true } }, { id: "mistral-ocr-latest", capabilities: { completion_chat: false } }] }).map((m) => m.id)).toEqual(["mistral-large-latest"]);
    expect(lerCatalogo("cloudflare", { result: [{ name: "@cf/openai/gpt-oss-120b" }, { name: "@hf/x/y" }] }).map((m) => m.id)).toEqual(["@cf/openai/gpt-oss-120b"]);
    expect(lerCatalogo("groq", "lixo")).toEqual([]);
  });
  const cat: CatalogoSalvo = {
    em: 1,
    por: {
      openrouter: [{ id: "nvidia/nemotron-3-ultra-550b-a55b:free", gratis: true }, { id: "nvidia/nemotron-3-super-120b-a12b:free", gratis: true }, { id: "openai/gpt-oss-120b:free", gratis: true }, { id: "qwen/qwen3-coder:free", gratis: true }, { id: "pago/modelo-grande-900b", gratis: false }],
      groq: [{ id: "openai/gpt-oss-120b", gratis: true }, { id: "llama-3.3-70b-versatile", gratis: true }],
    },
  };
  it("escolha automática: os mais fortes, uma família por vez, só de provedores com chave, sem pagos", () => {
    const a = escolherAuto(cat, { openrouter: "k".repeat(12), groq: "g".repeat(12) }, 4);
    expect(a).toHaveLength(4);
    expect(a[0]).toEqual({ p: "openrouter", m: "nvidia/nemotron-3-ultra-550b-a55b:free" });
    expect(a.some((x) => x.m.includes("pago"))).toBe(false);
    const fams = a.map((x) => x.m.split("/").pop()!.split("-")[0]);
    expect(new Set(fams).size).toBeGreaterThanOrEqual(3); // nemotron-super só entra depois das outras famílias
    expect(escolherAuto(cat, { groq: "g".repeat(12) }, 4).every((x) => x.p === "groq")).toBe(true);
    expect(escolherAuto(null, { groq: "g".repeat(12) }, 4)).toEqual([]);
    expect(vivosOrdenados(cat, new Set(["groq" as const])).map((x) => x.m)).toEqual(["openai/gpt-oss-120b", "llama-3.3-70b-versatile"]);
  });
  it("detecta modelos novos entre duas pesquisas (e nada na primeira)", () => {
    const depois: CatalogoSalvo = { em: 2, por: { ...cat.por, groq: [...cat.por.groq!, { id: "moonshotai/kimi-k3-instruct", gratis: true }] } };
    expect(novosModelos(cat, depois)).toEqual([{ p: "groq", m: "moonshotai/kimi-k3-instruct" }]);
    expect(novosModelos(null, depois)).toEqual([]);
  });
});

describe("Cloudflare: o ID da conta vai no endereço, então precisa ser exato", () => {
  const conta = "0123456789abcdef0123456789abcdef";
  it("monta o endereço e separa o token", () => {
    expect(baseEChave("cloudflare", `${conta}:token-secreto-123`)).toEqual({ base: `https://api.cloudflare.com/client/v4/accounts/${conta}/ai/v1`, key: "token-secreto-123" });
    expect(baseEChave("groq", "gsk_abc12345")).toEqual({ base: "https://api.groq.com/openai/v1", key: "gsk_abc12345" });
  });
  it.each(["sem-dois-pontos-aqui", "curto:token-secreto-123", `${conta}/../x:token-secreto-123`, `${conta}:curto`, `${conta}x:token-secreto-123`])("recusa %s", (k) => expect(baseEChave("cloudflare", k)).toBeNull());
});

afterEach(() => vi.unstubAllGlobals());
