import { afterEach, describe, expect, it, vi } from "vitest";
import { cabecalhosIA, conselhoDosCabecalhos, rotearConselho, salvarConselho } from "@/lib/conselho";

function lsFalso() {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
}
const OR = "sk-or-v1-chave-openrouter";
const GQ = "gsk_chave_da_groq_123";
const CONTA = "0123456789abcdef0123456789abcdef";
const CF = `${CONTA}:token-cloudflare-123`;
const MS = "chave-mistral-de-teste-1";
let n = 0;
const body = (t = "por que o céu é azul? explique") => JSON.stringify({ mode: "jarvis", messages: [{ role: "user", content: t }] });
const post = (route: { POST: (r: Request) => Promise<Response> }, h: Record<string, string>, b = body(), url = "http://localhost/api/chat/stream") =>
  route.POST(new Request(url, { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost", "x-real-ip": `10.9.0.${++n}`, ...h }, body: b }));
async function load(rota: string) {
  vi.resetModules();
  vi.stubEnv("MAXIMUS_TRUST_PROXY", "1");
  vi.stubEnv("AI_GATEWAY_API_KEY", "");
  return import(rota);
}
const eventos = async (res: Response) => (await res.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
const sse = (txt: string) => new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); c.enqueue(e.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: txt } }] })}\n\ndata: [DONE]\n\n`)); c.close(); } }), { status: 200 });
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

type Chamada = { url: string; auth: string; modelo: string; sintese: boolean };
/** Provedores simulados: `cai` lista modelos que respondem 429 (ou 500). */
function simula(cai: Record<string, number> = {}) {
  const cs: Chamada[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const j = JSON.parse(String(init.body));
    const sintese = JSON.stringify(j.messages).includes("RESPOSTAS DOS ESPECIALISTAS");
    cs.push({ url, auth: String((init.headers as Record<string, string>).Authorization), modelo: j.model, sintese });
    if (cai[j.model]) return new Response("{}", { status: cai[j.model] });
    const txt = sintese ? `Final de ${j.model}` : `Opinião de ${j.model}`;
    return j.stream ? sse(txt) : new Response(JSON.stringify({ choices: [{ message: { content: txt } }] }), { status: 200 });
  });
  return cs;
}
const NEM = "nvidia/nemotron-3-ultra-550b-a55b:free";
const base = { chaves: { openrouter: OR, groq: GQ, cloudflare: CF, mistral: MS }, sempre: false };
const cabecalho = (extra: Record<string, unknown> = {}, membros = [{ p: "openrouter", m: NEM }, { p: "groq", m: "openai/gpt-oss-120b" }, { p: "mistral", m: "mistral-large-latest" }]) => {
  lsFalso();
  expect(salvarConselho({ ...base, membros, ...extra } as never)).toBe(true);
  return cabecalhosIA();
};

describe("novos provedores no cabeçalho e no servidor", () => {
  it("Cloudflare e Mistral: endereço fixo, token separado do ID da conta, cada chave só no seu provedor", async () => {
    const h = cabecalho({}, [{ p: "cloudflare", m: "@cf/openai/gpt-oss-120b" }, { p: "mistral", m: "mistral-large-latest" }]);
    const c = conselhoDosCabecalhos(new Headers(h));
    if (!c || c === "invalido") throw new Error("esperava conselho");
    expect(c.vozes[0].cfg.base).toBe(`https://api.cloudflare.com/client/v4/accounts/${CONTA}/ai/v1`);
    expect(c.vozes[0].key).toBe("token-cloudflare-123");
    expect(c.vozes[1].cfg.base).toBe("https://api.mistral.ai/v1");
    expect(c.vozes[1].key).toBe(MS);
  });
  it("chave do Cloudflare sem ID da conta válido: cabeçalho recusado", () => {
    const h = cabecalho({}, [{ p: "cloudflare", m: "@cf/openai/gpt-oss-120b" }]);
    const j = JSON.parse(h["x-maximus-conselho"]);
    j.k.cloudflare = "sem-id:token-cloudflare-123";
    expect(conselhoDosCabecalhos(new Headers({ "x-maximus-conselho": JSON.stringify(j) }))).toBe("invalido");
  });
});

describe("fallback explícito, modelo real e juiz de reserva", () => {
  it("uma voz cai (429): uma reserva assume, a troca é avisada e os modelos reais vêm no fim", async () => {
    const cs = simula({ "openai/gpt-oss-120b": 429 });
    const rota = await load("@/app/api/chat/stream/route");
    const ev = await eventos(await post(rota, cabecalho()));
    const fb = ev.filter((e) => e.t === "fb");
    expect(fb).toHaveLength(1);
    expect(fb[0]).toMatchObject({ de: "groq · openai/gpt-oss-120b", motivo: "limite grátis" });
    expect(String(fb[0].para)).toMatch(/^(openrouter|groq|mistral) · /); // reserva só de provedor já em uso: nenhuma chave a mais viaja
    expect(String(fb[0].para)).not.toContain("gpt-oss-120b\"");
    const fim = ev[ev.length - 1] as { modelos: string[]; trocas: unknown[]; aviso?: string };
    expect(fim.aviso).toBeUndefined(); // as 3 vozes responderam
    expect(fim.modelos).toContain(String(fb[0].para));
    expect(fim.modelos.some((m) => m === "groq · openai/gpt-oss-120b")).toBe(false);
    expect(fim.trocas).toHaveLength(1);
    expect(cs.filter((c) => c.url.includes("groq")).every((c) => c.auth === `Bearer ${GQ}`)).toBe(true);
    expect(JSON.stringify(ev)).not.toContain(GQ);
  });
  it("o juiz cai: outra voz escreve a síntese e a troca é registrada", async () => {
    simula({ [NEM]: 500 });
    const rota = await load("@/app/api/chat/stream/route");
    const ev = await eventos(await post(rota, cabecalho({ juiz: { p: "openrouter", m: NEM } }, [{ p: "openrouter", m: NEM }, { p: "groq", m: "openai/gpt-oss-120b" }, { p: "mistral", m: "mistral-large-latest" }])));
    const fim = ev[ev.length - 1] as { text: string; modelos: string[] };
    expect(fim.text).toMatch(/^Final de /);
    expect(fim.text).not.toContain(NEM);
    expect(fim.modelos.some((m) => m.startsWith("juiz: "))).toBe(true);
    expect(ev.some((e) => e.t === "fb")).toBe(true);
  });
  it("conversa curta: o juiz cai e a próxima voz responde, com o nome real no fim", async () => {
    simula({ [NEM]: 429 });
    const rota = await load("@/app/api/chat/stream/route");
    const ev = await eventos(await post(rota, cabecalho(), body("oi, tudo bem")));
    const fim = ev[ev.length - 1] as { source: string; modelos: string[]; trocas: { de: string }[] };
    expect(fim.source).toBe("llm");
    expect(fim.trocas[0].de).toBe(`openrouter · ${NEM}`);
    expect(fim.modelos).toHaveLength(1);
    expect(fim.modelos[0]).not.toContain(NEM);
  });
  it("rota sem fluxo (agentes) também devolve os modelos reais", async () => {
    simula();
    const rota = await load("@/app/api/chat/route");
    const res = await post(rota, cabecalho(), body(), "http://localhost/api/chat");
    const j = await res.json();
    expect(j.source).toBe("llm");
    expect(j.modelos.length).toBeGreaterThanOrEqual(3);
    expect(j.modelos[0]).toMatch(/^(openrouter|groq|mistral) · /);
  });
});

describe("roteamento por tarefa", () => {
  it("em código, as vozes de código sobem; as que sobram viram reservas; o juiz fica", () => {
    const h = cabecalho(
      { rotear: true },
      [{ p: "openrouter", m: NEM }, { p: "openrouter", m: "qwen/qwen3-coder:free" }, { p: "groq", m: "openai/gpt-oss-120b" }, { p: "groq", m: "openai/gpt-oss-20b" }, { p: "mistral", m: "mistral-large-latest" }, { p: "openrouter", m: "google/gemma-4-31b-it:free" }],
    );
    const c = conselhoDosCabecalhos(new Headers(h));
    if (!c || c === "invalido") throw new Error("esperava conselho");
    expect(c.rotear).toBe(true);
    const r = rotearConselho(c, "escreva uma função em python que ordene uma lista");
    expect(r.tarefa).toBe("codigo");
    expect(r.conselho.vozes).toHaveLength(4);
    expect(r.conselho.vozes.map((v) => v.m)).toContain("qwen/qwen3-coder:free");
    expect(r.conselho.vozes).toContain(r.conselho.juiz);
    expect(r.conselho.reservas.length).toBeGreaterThanOrEqual(2);
    // sem rotear, nada muda
    const sem = conselhoDosCabecalhos(new Headers(cabecalho({ rotear: false })));
    if (!sem || sem === "invalido") throw new Error("esperava conselho");
    // sem roteamento as mesmas vozes ficam (só a amostragem da tarefa é aplicada, em cópias)
    const rot = rotearConselho(sem, "escreva uma função em python").conselho;
    expect(rot.vozes.map((v) => v.m)).toEqual(sem.vozes.map((v) => v.m));
    expect(rot.reservas.map((v) => v.m)).toEqual(sem.reservas.map((v) => v.m));
  });
  it("de ponta a ponta: pergunta de código chama no máximo 4 vozes mais a síntese e informa a tarefa", async () => {
    const cs = simula();
    const rota = await load("@/app/api/chat/stream/route");
    const membros = [{ p: "openrouter", m: NEM }, { p: "openrouter", m: "qwen/qwen3-coder:free" }, { p: "groq", m: "openai/gpt-oss-120b" }, { p: "groq", m: "openai/gpt-oss-20b" }, { p: "mistral", m: "mistral-large-latest" }];
    const ev = await eventos(await post(rota, cabecalho({ rotear: true }, membros), body("escreva uma função em python que ordene uma lista")));
    expect(cs.filter((c) => !c.sintese)).toHaveLength(4);
    expect(cs.filter((c) => c.sintese)).toHaveLength(1);
    expect(ev[ev.length - 1]).toMatchObject({ t: "fim", source: "llm", tarefa: "código" });
  });
});

describe("/api/modelos (catálogo vivo)", () => {
  const chama = async (corpo: unknown, headers: Record<string, string> = {}) => {
    const rota = await load("@/app/api/modelos/route");
    return rota.POST(new Request("http://localhost/api/modelos", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost", "x-real-ip": `10.9.1.${++n}`, ...headers }, body: JSON.stringify(corpo) }));
  };
  it("lista com a chave do usuário, no endereço fixo do provedor, e filtra o que não é chat", async () => {
    let visto = { url: "", auth: "" };
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      visto = { url, auth: String((init.headers as Record<string, string>).Authorization) };
      return new Response(JSON.stringify({ data: [{ id: "openai/gpt-oss-120b", active: true }, { id: "whisper-large-v3", active: true }] }), { status: 200 });
    });
    const res = await chama({ p: "groq", k: GQ });
    expect(await res.json()).toEqual({ modelos: [{ id: "openai/gpt-oss-120b", gratis: true }], total: 1 });
    expect(visto).toEqual({ url: "https://api.groq.com/openai/v1/models", auth: `Bearer ${GQ}` });
  });
  it("Cloudflare usa o endereço de busca de modelos de texto da própria conta", async () => {
    let url = "";
    vi.stubGlobal("fetch", async (u: string) => ((url = u), new Response(JSON.stringify({ result: [{ name: "@cf/openai/gpt-oss-120b" }] }), { status: 200 })));
    const res = await chama({ p: "cloudflare", k: CF });
    expect((await res.json()).modelos[0].id).toBe("@cf/openai/gpt-oss-120b");
    expect(url).toBe(`https://api.cloudflare.com/client/v4/accounts/${CONTA}/ai/models/search?task=Text%20Generation&per_page=100`);
  });
  it("recusa provedor desconhecido, URL no lugar do nome, chave curta, outra origem e GET; chave recusada vira 401", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 401 }));
    expect((await chama({ p: "evil.com", k: GQ })).status).toBe(400);
    expect((await chama({ p: "groq", k: "curta" })).status).toBe(400);
    expect((await chama({ p: "groq", k: GQ, base: "https://evil.com" })).status).toBe(400);
    expect((await chama({ p: "cloudflare", k: "sem-id:token-cloudflare-123" })).status).toBe(400);
    expect((await chama({ p: "groq", k: GQ }, { origin: "http://evil.com" })).status).toBe(403);
    expect((await chama({ p: "groq", k: GQ })).status).toBe(401);
    const rota = await load("@/app/api/modelos/route");
    expect((await rota.GET()).status).toBe(405);
  });
});
