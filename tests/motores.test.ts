import { describe, expect, it, vi } from "vitest";
import { detectarHardware, modelosQueCabem, recomendado } from "@/lib/motores/hardware";
import { MOTORES, baseDe, conversarNoMotor, escolherMotor, gravarMotor, lerMotor, sondar, sondarTodos, type ConfigMotor, type Sondagem } from "@/lib/motores/motores";
import { conversarNoMotorLocal } from "@/lib/chatmotor";
import { amostrar, estimarTokens, motorDe, paraCsv, relatorio } from "@/lib/telemetria/telemetria";
import { adicionarTrace, type Trace } from "@/lib/aprendizado/traces";

describe("hardware: só o que o navegador informa", () => {
  const gpu = (maxBuffer: number) => ({ requestAdapter: async () => ({ info: { vendor: "nvidia", architecture: "ampere" }, limits: { maxBufferSize: maxBuffer }, features: { has: (f: string) => f === "shader-f16" } }) });
  it("sem WebGPU nenhum modelo do navegador cabe e não há recomendação", async () => {
    const hw = await detectarHardware({ hardwareConcurrency: 4, deviceMemory: 4 });
    expect(hw.gpu.disponivel).toBe(false);
    expect(modelosQueCabem(hw).every((m) => m.cabe === "nao")).toBe(true);
    expect(recomendado(modelosQueCabem(hw))).toBeNull();
  });
  it("GPU grande: recomenda o maior que cabe com folga; GPU pequena: só os leves", async () => {
    const grande = await detectarHardware({ hardwareConcurrency: 16, deviceMemory: 8, gpu: gpu(8 * 2 ** 30) });
    expect(grande.gpu).toMatchObject({ disponivel: true, f16: true, maxBufferGB: 8 });
    const cg = modelosQueCabem(grande);
    expect(recomendado(cg)?.id).toBe("Qwen3-4B-q4f16_1-MLC"); // o 8B só "talvez": sem folga garantida, não é recomendado
    expect(cg.find((m) => m.id.startsWith("Qwen3-8B"))?.cabe).toBe("talvez");
    const pequena = await detectarHardware({ hardwareConcurrency: 4, deviceMemory: 2, gpu: gpu(1 * 2 ** 30) });
    const c = modelosQueCabem(pequena);
    expect(c.find((m) => m.id.startsWith("Qwen3-8B"))?.cabe).toBe("nao");
    expect(c.find((m) => m.id.startsWith("Llama-3.2-1B"))?.cabe).not.toBe("nao");
  });
  it("não quebra se o adaptador falhar", async () => {
    const hw = await detectarHardware({ gpu: { requestAdapter: async () => { throw new Error("x"); } } });
    expect(hw.gpu.disponivel).toBe(false);
  });
});

const resp = (corpo: unknown, ok = true, status = 200) => ({ ok, status, json: async () => corpo });
describe("sondagem dos motores (Ollama, llama.cpp, vLLM, SGLang)", () => {
  it("só fala com 127.0.0.1 nas portas padrão", async () => {
    const urls: string[] = [];
    await sondarTodos(async (u) => { urls.push(u); return resp({}); });
    expect(urls.sort()).toEqual(["http://127.0.0.1:11434/api/tags", "http://127.0.0.1:30000/v1/models", "http://127.0.0.1:8000/v1/models", "http://127.0.0.1:8080/v1/models"].sort());
  });
  it("lê os modelos de cada formato e reporta a latência", async () => {
    const o = await sondar("ollama", async () => resp({ models: [{ name: "llama3.2:3b" }, { name: "qwen2.5:7b" }] }));
    expect(o).toMatchObject({ disponivel: true, modelos: ["llama3.2:3b", "qwen2.5:7b"] });
    expect(o.ms).not.toBeNull();
    const v = await sondar("vllm", async () => resp({ data: [{ id: "meta/llama" }] }));
    expect(v.modelos).toEqual(["meta/llama"]);
  });
  it("motor desligado ou sem autorização aparece como indisponível, com o motivo", async () => {
    const s = await sondar("sglang", async () => { throw new TypeError("Failed to fetch"); });
    expect(s.disponivel).toBe(false);
    expect(s.erro).toMatch(/não encontrado/);
    expect((await sondar("llamacpp", async () => resp({}, false, 500))).erro).toMatch(/500/);
  });
});

describe("escolha e fallback", () => {
  const s = (id: Sondagem["id"], disponivel: boolean, modelos: string[] = []): Sondagem => ({ id, disponivel, modelos, ms: disponivel ? 5 : null, ...(disponivel ? {} : { erro: "não encontrado" }) });
  const cfg: ConfigMotor = { ordem: ["vllm", "ollama", "webllm"], modelos: { ollama: "llama3.2:3b" } };
  it("usa o primeiro disponível da ordem", () => {
    const e = escolherMotor(cfg, [s("vllm", true, ["m1"]), s("ollama", true, ["llama3.2:3b"])], true);
    expect(e).toMatchObject({ motor: "vllm", modelo: "m1", fallback: false });
  });
  it("cai para o próximo explicando por quê; o modelo pedido precisa estar instalado", () => {
    const e = escolherMotor(cfg, [s("vllm", false), s("ollama", true, ["outro"])], true)!;
    expect(e.motor).toBe("webllm");
    expect(e.fallback).toBe(true);
    expect(e.saltados.map((x) => x.motor)).toEqual(["vllm", "ollama"]);
    expect(e.saltados[1].porque).toMatch(/llama3\.2:3b/);
  });
  it("sem nada disponível: nulo", () => expect(escolherMotor({ ordem: ["ollama"], modelos: {} }, [s("ollama", false)], false)).toBeNull());
  it("persiste e valida a configuração", () => {
    const mem = new Map<string, string>();
    const a = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    gravarMotor(cfg, a);
    expect(lerMotor(a)).toEqual(cfg);
    mem.set("maximus.motores.v1", JSON.stringify({ ordem: ["http://evil"], modelos: {} }));
    expect(lerMotor(a)).toBeNull();
    gravarMotor(null, a);
    expect(mem.size).toBe(0);
  });
  it("as portas dos motores não colidem e as URLs são locais", () => {
    expect(new Set(MOTORES.map((m) => m.porta)).size).toBe(MOTORES.length);
    for (const m of MOTORES) expect(baseDe(m.id)).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  });
});

const sseResp = (...partes: string[]) => new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); for (const p of partes) c.enqueue(e.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`)); c.enqueue(e.encode("data: [DONE]\n\n")); c.close(); } }), { status: 200 });
describe("conversa no motor (API compatível com OpenAI, em fluxo)", () => {
  it("monta o texto aos pedaços e manda stream:true", async () => {
    let corpo: Record<string, unknown> = {};
    const aos: string[] = [];
    const t = await conversarNoMotor("ollama", "llama3.2:3b", [{ role: "user", content: "oi" }], (d) => aos.push(d), undefined, async (u, i) => { expect(u).toBe("http://127.0.0.1:11434/v1/chat/completions"); corpo = JSON.parse(String(i.body)); return sseResp("Olá", ", tudo", " bem"); });
    expect(t).toBe("Olá, tudo bem");
    expect(aos).toEqual(["Olá", ", tudo", " bem"]);
    expect(corpo).toMatchObject({ model: "llama3.2:3b", stream: true });
  });
  it("erro HTTP vira exceção", async () => {
    await expect(conversarNoMotor("vllm", "m", [], () => {}, undefined, async () => new Response("x", { status: 500 }))).rejects.toThrow(/500/);
  });
});

describe("chat com motor local e fallback quando um motor desconecta (teste funcional 9)", () => {
  const payload = { mode: "jarvis", messages: [{ role: "user", content: "explique por que o céu é azul com detalhes" }] };
  const sond = [{ id: "vllm", disponivel: true, modelos: ["m1"], ms: 3 }, { id: "ollama", disponivel: true, modelos: ["llama3.2:3b"], ms: 4 }, { id: "llamacpp", disponivel: false, modelos: [], ms: null, erro: "não encontrado" }, { id: "sglang", disponivel: false, modelos: [], ms: null, erro: "não encontrado" }] as Sondagem[];
  it("responde pelo primeiro motor e identifica o modelo real", async () => {
    const r = await conversarNoMotorLocal(payload, { ordem: ["vllm", "ollama"], modelos: {} }, {}, undefined, { sondar: async () => sond, conversar: async (id, m, _msgs, on) => { on("Porque o ar espalha a luz azul."); return "Porque o ar espalha a luz azul."; } });
    expect(r.source).toBe("llm");
    expect(r.modelos).toEqual(["vllm · m1"]);
    expect(r.trocas).toEqual([]);
  });
  it("o motor 1 cai no meio: assume o 2, registra a queda e não perde a resposta", async () => {
    const chamados: string[] = [];
    const quedas: string[] = [];
    const r = await conversarNoMotorLocal(payload, { ordem: ["vllm", "ollama"], modelos: {} }, { troca: (t) => quedas.push(t.de) }, undefined, {
      sondar: async () => sond,
      conversar: async (id) => { chamados.push(id); if (id === "vllm") throw new Error("conexão recusada"); return "Resposta do Ollama."; },
    });
    expect(chamados).toEqual(["vllm", "ollama"]);
    expect(r.text).toBe("Resposta do Ollama.");
    expect(r.modelos).toEqual(["ollama · llama3.2:3b"]);
    expect(r.trocas?.[0]).toMatchObject({ de: expect.stringContaining("vLLM"), motivo: "conexão recusada" });
    expect(quedas).toHaveLength(1);
  });
  it("todos caem: devolve o cérebro local e avisa, sem inventar resposta de IA", async () => {
    const r = await conversarNoMotorLocal(payload, { ordem: ["vllm", "ollama"], modelos: {} }, {}, undefined, { sondar: async () => sond, conversar: async () => { throw new Error("caiu"); } });
    expect(r.source).toBe("local");
    expect(r.aviso).toMatch(/Nenhum motor local respondeu/);
    expect(r.trocas?.length).toBe(2);
  });
  it("contas exatas nem chegam ao motor", async () => {
    const conversar = vi.fn();
    const r = await conversarNoMotorLocal({ mode: "jarvis", messages: [{ role: "user", content: "15% de 200" }] }, { ordem: ["vllm"], modelos: {} }, {}, undefined, { sondar: async () => sond, conversar });
    expect(conversar).not.toHaveBeenCalled();
    expect(r.source).toBe("local");
  });
});

describe("telemetria por agente e tarefa", () => {
  let tr: Trace[] = [];
  const add = (o: Partial<Trace> & { pedido: string }, q: number) => { tr = adicionarTrace(tr, { origem: "agente", tarefa: "geral", modelos: [], caiu: [], ferramentas: [], ms: 1000, auto: { ok: true, motivo: "" }, ...o }, q); };
  add({ pedido: "a1", agente: "royal", modelos: ["ollama · llama3.2:3b"], ms: 2000, tok: { e: 100, s: 400 } }, 1);
  add({ pedido: "a2", agente: "royal", modelos: ["ollama · llama3.2:3b"], ms: 4000, tok: { e: 50, s: 200 }, auto: { ok: false, motivo: "x" } }, 2);
  add({ pedido: "a3", agente: "courage", modelos: ["groq · openai/gpt-oss-20b"], caiu: ["openrouter · qwen"], ms: 1000, tok: { e: 10, s: 100 } }, 3);
  it("agrega por agente com latência, tokens estimados e quedas; custo é zero", () => {
    const l = relatorio(tr, "agente");
    const royal = l.find((x) => x.chave === "royal")!;
    expect(royal).toMatchObject({ n: 2, taxaOk: 0.5, msMedio: 3000, msP95: 4000, tokEnt: 150, tokSai: 600, custoReais: 0 });
    expect(royal.tokPorSeg).toBe(100);
    expect(l.find((x) => x.chave === "courage")?.quedas).toBe(1);
    expect(royal.energiaWh).toBeNull(); // sem watts informados, não se inventa energia
  });
  it("energia só com os watts do dono, e rotulada como estimativa no CSV", () => {
    const l = relatorio(tr, "motor", { watts: 36 });
    expect(l.find((x) => x.chave === "ollama")?.energiaWh).toBe(0.06); // 36 W × 6 s
    expect(paraCsv(l).split("\n")[0]).toContain("energia_wh_est");
  });
  it("agrupa por motor, tarefa e modelo", () => {
    expect(relatorio(tr, "motor").map((x) => x.chave).sort()).toEqual(["groq", "ollama"]);
    expect(relatorio(tr, "tarefa")[0].n).toBe(3);
    expect(relatorio(tr, "modelo").length).toBe(2);
    expect(motorDe("groq · x")).toBe("groq");
  });
  it("estimativas e amostra do navegador sem inventar", async () => {
    expect(estimarTokens("a".repeat(36))).toBe(10);
    const a = await amostrar();
    expect(a.heapMB === null || a.heapMB > 0).toBe(true);
  });
});

import { medirMotor, ranquear } from "@/lib/motores/motores";
describe("avaliação de backends (medição real do tempo)", () => {
  it("cronometra primeiro pedaço e total, e ranqueia por velocidade; quem falha vai para o fim", async () => {
    let t = 0;
    const relogio = () => t;
    const lento = async (_i: MotorId, _m: string, _msgs: unknown, on: (d: string) => void) => { t += 500; on("1,"); t += 1500; return "1, 2, 3, 4, 5, 6, 7, 8, 9, 10".repeat(2); };
    const rapido = async (_i: MotorId, _m: string, _msgs: unknown, on: (d: string) => void) => { t += 100; on("1,"); t += 400; return "1, 2, 3, 4, 5, 6, 7, 8, 9, 10".repeat(2); };
    const quebra = async () => { throw new Error("conexão recusada"); };
    const a = await medirMotor("ollama", "m", lento as never, relogio);
    t = 0;
    const b = await medirMotor("vllm", "m", rapido as never, relogio);
    const c = await medirMotor("sglang", "m", quebra as never, relogio);
    expect(a).toMatchObject({ ok: true, msPrimeiro: 500, msTotal: 2000 });
    expect(b).toMatchObject({ ok: true, msPrimeiro: 100, msTotal: 500 });
    expect(b.tokPorSeg!).toBeGreaterThan(a.tokPorSeg!);
    expect(c).toMatchObject({ ok: false, erro: "conexão recusada" });
    expect(ranquear([c, a, b]).map((x) => x.motor)).toEqual(["vllm", "ollama", "sglang"]);
  });
});
type MotorId = import("@/lib/motores/motores").MotorId;
