import { afterEach, describe, expect, it, vi } from "vitest";

const unload = vi.fn(async () => {});
const interrupt = vi.fn(async () => {});
let ultimo: { messages: { role: string; content: string }[] } | null = null;

vi.mock("@mlc-ai/web-llm", () => ({
  CreateWebWorkerMLCEngine: async (_w: unknown, _id: string, cfg: { initProgressCallback: (r: { progress: number; text: string }) => void }) => {
    cfg.initProgressCallback({ progress: 0.5, text: "Fetching param cache" });
    cfg.initProgressCallback({ progress: 1, text: "Pronto" });
    return {
      unload,
      interruptGenerate: interrupt,
      chat: {
        completions: {
          create: async (req: { messages: { role: string; content: string }[] }) => {
            ultimo = req;
            return (async function* () {
              for (const d of (globalThis as { __d?: string[] }).__d ?? ["A resposta ", "é ", "56."]) yield { choices: [{ delta: { content: d } }] };
            })();
          },
        },
      },
    };
  },
}));

afterEach(() => vi.unstubAllGlobals());

describe("IA no navegador: fluxo completo com motor simulado", () => {
  it("carrega com progresso, transmite a resposta e manda só instrução curta + fim da conversa", async () => {
    vi.stubGlobal("navigator", { gpu: {} });
    vi.stubGlobal("Worker", class { terminate() {} });
    const { conversarNoNavegador } = await import("@/lib/chatlocal");
    const { MODELOS_LOCAIS } = await import("@/lib/llmlocal");
    const pedacos: string[] = [];
    const prog: number[] = [];
    const msgs = Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `m${i}` }));
    msgs.push({ role: "user", content: "Explique a fotossíntese" });
    const r = await conversarNoNavegador({ mode: "jarvis", messages: msgs.slice(-11) }, { modelo: MODELOS_LOCAIS[0].id }, { resposta: (s) => pedacos.push(s), carregando: (f) => prog.push(f) });
    expect(r).toMatchObject({ source: "llm", text: "A resposta é 56." });
    expect(pedacos).toEqual(["A resposta ", "é ", "56."]);
    expect(prog).toEqual([0.5, 1]);
    expect(ultimo!.messages[0].role).toBe("system");
    expect(ultimo!.messages[0].content.length).toBeLessThan(1500);
    expect(ultimo!.messages.length).toBeLessThanOrEqual(7);
    expect(ultimo!.messages.at(-1)!.content).toBe("Explique a fotossíntese");
  });
});

describe("IA no navegador: modelo que pensa (Qwen3)", () => {
  it("o pensamento vai para o painel e não entra na resposta", async () => {
    vi.stubGlobal("navigator", { gpu: {} });
    vi.stubGlobal("Worker", class { terminate() {} });
    (globalThis as { __d?: string[] }).__d = ["<think>Vou pensar. ", "8*7=56</think>", "É 56."];
    const { conversarNoNavegador } = await import("@/lib/chatlocal");
    const pens: string[] = [];
    const resp: string[] = [];
    const r = await conversarNoNavegador({ mode: "jarvis", messages: [{ role: "user", content: "Explique por que 8 vezes 7 dá 56" }] }, { modelo: "Qwen3-4B-q4f16_1-MLC" }, { raciocinio: (s) => pens.push(s), resposta: (s) => resp.push(s) });
    delete (globalThis as { __d?: string[] }).__d;
    expect(r).toMatchObject({ source: "llm", text: "É 56." });
    expect(pens.join("")).toContain("8*7=56");
    expect(resp.join("")).toBe("É 56.");
  });
});
