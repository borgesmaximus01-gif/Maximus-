import { describe, expect, it, vi, afterEach } from "vitest";
import { PROVEDORES, baseEChave, lerChaveKaggle } from "@/lib/cerebroia";
import { conselhoDosCabecalhos, H_CONSELHO } from "@/lib/conselho";
import { conversarEmFluxo } from "@/lib/llmstream";
import { identidadeNo, lerEstado, resumoHardware } from "@/lib/kaggle";

const TOKEN = "T".repeat(32);
const URL_OK = "https://uso-gato-azul.trycloudflare.com";

describe("chave do nó Kaggle (SSRF)", () => {
  it("aceita só https em subdomínio trycloudflare.com, sem porta, usuário ou caminho", () => {
    expect(lerChaveKaggle(`${URL_OK}|${TOKEN}`)).toEqual({ url: URL_OK, token: TOKEN });
    expect(lerChaveKaggle(`${URL_OK}/|${TOKEN}`)?.url).toBe(URL_OK);
  });
  it.each([
    "http://a.trycloudflare.com",
    "https://trycloudflare.com",
    "https://a.trycloudflare.com.evil.com",
    "https://evil.com/.trycloudflare.com",
    "https://a.trycloudflare.com:8443",
    "https://u:p@a.trycloudflare.com",
    "https://a.trycloudflare.com/v1",
    "https://a.trycloudflare.com?x=1",
    "https://127.0.0.1",
    "https://169.254.169.254",
    "https://localhost",
    "https://[::1]",
  ])("recusa %s", (u) => {
    expect(lerChaveKaggle(`${u}|${TOKEN}`)).toBeNull();
  });
  it("recusa token curto ou ausente", () => {
    expect(lerChaveKaggle(`${URL_OK}|curto`)).toBeNull();
    expect(lerChaveKaggle(URL_OK)).toBeNull();
  });
  it("baseEChave monta /v1 e separa o token", () => {
    expect(baseEChave("kaggle", `${URL_OK}|${TOKEN}`)).toEqual({ base: `${URL_OK}/v1`, key: TOKEN });
    expect(baseEChave("kaggle", "lixo")).toBeNull();
    expect(PROVEDORES.kaggle.base).toContain("trycloudflare.com");
  });
});

describe("conselho com nó Kaggle", () => {
  const cab = (corpo: unknown) => new Headers({ [H_CONSELHO]: JSON.stringify(corpo) });
  it("cria a voz kaggle sem fluxo e só com a chave dela", () => {
    const c = conselhoDosCabecalhos(cab({ k: { kaggle: `${URL_OK}|${TOKEN}` }, m: [["kaggle", "gpt-oss-20b"]], s: 0 }));
    expect(c).not.toBe("invalido");
    if (c === null || c === "invalido") return;
    expect(c.vozes[0].cfg.base).toBe(`${URL_OK}/v1`);
    expect(c.vozes[0].cfg.semFluxo).toBe(true);
    expect(c.vozes[0].key).toBe(TOKEN);
  });
  it("chave de endereço fora da lista torna o conselho inválido", () => {
    expect(conselhoDosCabecalhos(cab({ k: { kaggle: `https://evil.com|${TOKEN}` }, m: [["kaggle", "x"]], s: 0 }))).toBe("invalido");
  });
});

describe("conversa sem SSE", () => {
  afterEach(() => vi.restoreAllMocks());
  it("pede a resposta inteira (stream ausente), sem seguir redirecionamento", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: "olá do Kaggle" } }] }), { status: 200 }));
    const out: string[] = [];
    for await (const p of conversarEmFluxo(TOKEN, [{ role: "user", content: "oi" }], new AbortController().signal, 100, { base: `${URL_OK}/v1`, model: "gpt-oss-20b" })) out.push(p.s);
    expect(out.join("")).toBe("olá do Kaggle");
    const [, init] = f.mock.calls[0];
    expect(JSON.parse(String(init?.body)).stream).toBeUndefined();
    expect(init?.redirect).toBe("error");
  });
});

describe("identidade e estado", () => {
  it("bate com o cálculo do nó em Python (tests/test_kaggle_node.py)", async () => {
    expect(await identidadeNo("abcdefghijklmnopqrstuvwxyz012345")).toEqual({
      id: "1085c63fd1989731ed0781c1ca1adf31",
      auth: "647bef811258bd87b79031b2432ba4dc2e7a43bae8bdf5b4c384500a2a2cca50",
    });
  });
  it("lerEstado descarta o que não é plausível", () => {
    const e = lerEstado({ vivo: true, modelo: "m", hardware: { gpus: [{ nome: "T4", vram_mib: 15360 }, { nome: "x", vram_mib: -1 }], ram_mib: 29000, cpus: 4, disco_trabalho_gib: 19.5 }, sessao_s: 5 });
    expect(e.hardware?.gpus).toHaveLength(1);
    expect(lerEstado("lixo").vivo).toBe(false);
    expect(lerEstado({ vivo: true, hardware: { ram_mib: 1e30 } }).hardware).toBeUndefined();
  });
  it("o resumo não soma memória de nós diferentes", () => {
    const t = resumoHardware({ gpus: [{ nome: "Tesla T4", vram_mib: 15360 }, { nome: "Tesla T4", vram_mib: 15360 }], ram_mib: 29696, disco_trabalho_gib: 19.5, cpus: 4 });
    expect(t).toContain("2× Tesla T4");
    expect(t).toContain("não compartilhada");
  });
});
