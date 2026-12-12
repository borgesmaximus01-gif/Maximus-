import { afterEach, describe, expect, it, vi } from "vitest";
import { H_CONSELHO, cabecalhosIA, conselhoDosCabecalhos, cerebroUnico, deveReunir, lerConselho, membrosComChave, montarCompleto, perguntaDificil, removerConselho, salvarConselho, temIA } from "@/lib/conselho";
import { salvarCerebro } from "@/lib/cerebroia";

function lsFalso() {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
  return m;
}
const OR = "sk-or-v1-chave-openrouter";
const NV = "nvapi-chave-da-nvidia";
const GQ = "gsk_chave_da_groq_123";
let n = 0;
const body = (over = {}) => JSON.stringify({ mode: "jarvis", messages: [{ role: "user", content: "por que o céu é azul? explique" }], ...over });
const post = (route: { POST: (r: Request) => Promise<Response> }, h: Record<string, string>, b = body(), url = "http://localhost/api/chat/stream") =>
  route.POST(new Request(url, { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost", "x-real-ip": `10.7.0.${++n}`, ...h }, body: b }));
async function load(rota: string) {
  vi.resetModules();
  vi.stubEnv("MAXIMUS_TRUST_PROXY", "1");
  vi.stubEnv("AI_GATEWAY_API_KEY", "");
  return import(rota);
}
const eventos = async (res: Response) => (await res.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
const sse = (txt: string) =>
  new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); c.enqueue(e.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: txt } }] })}\n\ndata: [DONE]\n\n`)); c.close(); } }), { status: 200 });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const conselho = { chaves: { openrouter: OR, nvidia: NV, groq: GQ }, membros: [{ p: "openrouter", m: "nvidia/nemotron-3-ultra-550b-a55b:free" }, { p: "openrouter", m: "moonshotai/kimi-k2:free" }, { p: "groq", m: "openai/gpt-oss-120b" }], sempre: false } as const;
const cab = () => cabecalhosIA();

describe("Conselho de IAs: armazenamento e cabeçalho", () => {
  it("salva, lê, vira um cabeçalho só e remove", () => {
    const m = lsFalso();
    expect(temIA()).toBe(false);
    expect(cab()).toEqual({});
    expect(salvarConselho(JSON.parse(JSON.stringify(conselho)))).toBe(true);
    expect([...m.keys()]).toEqual(["maximus.conselho.v1"]);
    expect(lerConselho()?.membros).toHaveLength(3);
    expect(temIA()).toBe(true);
    const h = cab();
    expect(Object.keys(h)).toEqual([H_CONSELHO]);
    const j = JSON.parse(h[H_CONSELHO]);
    expect(j.k).toEqual({ openrouter: OR, groq: GQ }); // só as chaves dos provedores em uso
    expect(j.m).toHaveLength(3);
    expect(h[H_CONSELHO]).toMatch(/^[\x20-\x7e]+$/); // cabeçalho HTTP: só ASCII
    removerConselho();
    expect(lerConselho()).toBeNull();
  });
  it("recusa mais de 6 modelos, chave curta, modelo estranho e membro sem chave", () => {
    lsFalso();
    const ms = Array.from({ length: 7 }, (_, i) => ({ p: "openrouter" as const, m: `m/modelo-${i}` }));
    expect(salvarConselho({ chaves: { openrouter: OR }, membros: ms, sempre: false })).toBe(false);
    expect(salvarConselho({ chaves: { openrouter: "curta" }, membros: ms.slice(0, 1), sempre: false })).toBe(false);
    expect(salvarConselho({ chaves: { openrouter: OR }, membros: [{ p: "openrouter", m: "a b" }], sempre: false })).toBe(false);
    expect(salvarConselho({ chaves: { openrouter: OR }, membros: [{ p: "groq", m: "x" }], sempre: false })).toBe(false); // sem chave da Groq
  });
  it("o conselho tem prioridade sobre o cérebro de um modelo só; sem conselho, vale o cérebro simples", () => {
    lsFalso();
    salvarCerebro({ provedor: "gemini", modelo: "gemini-flash-latest", chave: "AIzaSy-chave-de-teste" });
    expect(Object.keys(cab())).toEqual(["x-maximus-ia", "x-maximus-modelo", "x-maximus-chave"]);
    salvarConselho(JSON.parse(JSON.stringify(conselho)));
    expect(Object.keys(cab())).toEqual([H_CONSELHO]);
  });
  it("conselho completo: o principal primeiro, sem repetir o mesmo modelo e com no máximo 6", () => {
    const so = montarCompleto({ openrouter: OR });
    expect(so[0].m).toBe("nvidia/nemotron-3-ultra-550b-a55b:free");
    expect(so.map((x) => x.p)).toEqual(so.map(() => "openrouter"));
    const tudo = montarCompleto({ openrouter: OR, nvidia: NV, groq: GQ, gemini: "AIzaSy-chave-de-teste" });
    expect(tudo).toHaveLength(6);
    const ids = tudo.map((x) => x.m.replace(/:free$/, ""));
    expect(new Set(ids).size).toBe(6);
    expect(montarCompleto({})).toEqual([]);
    expect(membrosComChave({ ...conselho, chaves: { groq: GQ } } as never).map((x) => x.p)).toEqual(["groq"]);
  });
});

describe("Conselho de IAs: servidor", () => {
  const h = (o: Record<string, string>) => new Headers(o);
  const ok = () => {
    lsFalso();
    salvarConselho(JSON.parse(JSON.stringify(conselho)));
    return cab();
  };
  it("lê o cabeçalho: endereço fixo por provedor e cada voz só recebe a chave do próprio provedor", () => {
    const c = conselhoDosCabecalhos(h(ok()));
    if (!c || c === "invalido") throw new Error("esperava conselho");
    expect(c.vozes).toHaveLength(3);
    expect(c.vozes[0]).toMatchObject({ key: OR, rotulo: "Nemotron 3 Ultra" });
    expect(c.vozes[0].cfg.base).toBe("https://openrouter.ai/api/v1");
    expect(c.vozes[2]).toMatchObject({ key: GQ });
    expect(c.vozes[2].cfg.base).toBe("https://api.groq.com/openai/v1");
    expect(c.juiz).toBe(c.vozes[0]);
    const u = cerebroUnico(h(ok()));
    expect(u).toMatchObject({ key: OR, proprio: true });
  });
  it("sem cabeçalho: null; lixo, chave faltando ou provedor desconhecido: inválido", () => {
    expect(conselhoDosCabecalhos(h({}))).toBeNull();
    for (const v of ["não-json", "{}", JSON.stringify({ k: {}, m: [["groq", "x"]], s: 0 }), JSON.stringify({ k: { groq: GQ }, m: [["evil", "x"]], s: 0 }), JSON.stringify({ k: { groq: GQ }, m: [["groq", "a b"]], s: 0 }), JSON.stringify({ k: { groq: GQ, extra: 1 }, m: [["groq", "x"]], s: 0 }), "x".repeat(4000)]) {
      expect(conselhoDosCabecalhos(h({ [H_CONSELHO]: v }))).toBe("invalido");
    }
    expect(cerebroUnico(h({ [H_CONSELHO]: "nao" }))).toBe("invalido");
  });
  it("o juiz escolhido vale; o conselho só se reúne em pergunta difícil (ou sempre)", () => {
    lsFalso();
    salvarConselho({ ...JSON.parse(JSON.stringify(conselho)), juiz: { p: "groq", m: "openai/gpt-oss-120b" } });
    const c = conselhoDosCabecalhos(h(cab()));
    if (!c || c === "invalido") throw new Error("esperava conselho");
    expect(c.juiz.key).toBe(GQ);
    expect(deveReunir(c, "oi")).toBe(false);
    expect(deveReunir(c, "por que o céu é azul?")).toBe(true);
    expect(deveReunir({ ...c, sempre: true }, "oi")).toBe(true);
    expect(perguntaDificil("Compare duas estratégias de estudo")).toBe(true);
    expect(perguntaDificil("bom dia")).toBe(false);
  });
});

describe("Conselho de IAs: conversa de ponta a ponta (provedores simulados)", () => {
  const cabecalho = () => {
    lsFalso();
    salvarConselho(JSON.parse(JSON.stringify(conselho)));
    return cab();
  };
  const simula = (falha?: string) => {
    const chamadas: { url: string; auth: string; modelo: string; sintese: boolean }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const j = JSON.parse(String(init.body));
      const sintese = JSON.stringify(j.messages).includes("RESPOSTAS DOS ESPECIALISTAS");
      chamadas.push({ url, auth: String((init.headers as Record<string, string>).Authorization), modelo: j.model, sintese });
      if (falha && j.model === falha) return new Response("{}", { status: 429 });
      const txt = sintese ? "Resposta final do juiz." : `Opinião de ${j.model}`;
      return j.stream ? sse(txt) : new Response(JSON.stringify({ choices: [{ message: { content: txt } }] }), { status: 200 });
    });
    return chamadas;
  };
  it("stream: três modelos respondem, o juiz une e a resposta final é a dele; cada chave vai só ao seu provedor", async () => {
    const cs = simula();
    const rota = await load("@/app/api/chat/stream/route");
    const ev = await eventos(await post(rota, cabecalho()));
    expect(ev.filter((e) => e.t === "v")).toHaveLength(3);
    const fim = ev[ev.length - 1];
    expect(fim).toMatchObject({ t: "fim", text: "Resposta final do juiz.", source: "llm" });
    expect(fim.aviso).toBeUndefined();
    expect(cs).toHaveLength(4); // 3 vozes + 1 síntese
    const juizCall = cs.filter((c) => c.sintese);
    expect(juizCall).toHaveLength(1);
    expect(juizCall[0].modelo).toBe("nvidia/nemotron-3-ultra-550b-a55b:free");
    for (const c of cs) {
      if (c.url.includes("openrouter")) expect(c.auth).toBe(`Bearer ${OR}`);
      if (c.url.includes("groq")) expect(c.auth).toBe(`Bearer ${GQ}`);
    }
    expect(JSON.stringify(ev)).not.toContain(OR);
    expect(JSON.stringify(ev)).not.toContain(GQ);
  });
  it("um modelo que falha é substituído por uma reserva (fallback explícito) e o conselho segue completo", async () => {
    simula("moonshotai/kimi-k2:free");
    const rota = await load("@/app/api/chat/stream/route");
    const ev = await eventos(await post(rota, cabecalho()));
    expect(ev.filter((e) => e.t === "fb")).toHaveLength(1);
    expect(ev.filter((e) => e.t === "v")).toHaveLength(3);
    expect(ev[ev.length - 1]).toMatchObject({ t: "fim", text: "Resposta final do juiz.", source: "llm" });
  });
  it("sem reservas, o modelo que falha é deixado de fora e o conselho segue, com aviso", async () => {
    simula("moonshotai/kimi-k2:free");
    const rota = await load("@/app/api/chat/stream/route");
    const h = cabecalho();
    const j = JSON.parse(h[H_CONSELHO]);
    delete j.r;
    const ev = await eventos(await post(rota, { [H_CONSELHO]: JSON.stringify(j) }));
    expect(ev.filter((e) => e.t === "v")).toHaveLength(2);
    expect(ev[ev.length - 1]).toMatchObject({ t: "fim", text: "Resposta final do juiz.", source: "llm", aviso: "2 de 3 IAs do conselho responderam." });
  });
  it("todos falham: cérebro local com o motivo", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 401 }));
    const rota = await load("@/app/api/chat/stream/route");
    const fim = (await eventos(await post(rota, cabecalho()))).pop()!;
    expect(fim).toMatchObject({ t: "fim", source: "local" });
    expect(String(fim.aviso)).toMatch(/chave/);
  });
  it("conversa curta vai direto ao juiz (uma chamada, sem conselho)", async () => {
    const cs = simula();
    const rota = await load("@/app/api/chat/stream/route");
    const ev = await eventos(await post(rota, cabecalho(), body({ messages: [{ role: "user", content: "oi, tudo bem" }] })));
    expect(ev.some((e) => e.t === "v")).toBe(false);
    expect(cs.every((c) => c.modelo === "nvidia/nemotron-3-ultra-550b-a55b:free")).toBe(true);
    expect(ev[ev.length - 1]).toMatchObject({ t: "fim", source: "llm" });
  });
  it("rota sem fluxo (usada pelos agentes) também reúne o conselho", async () => {
    const cs = simula();
    const rota = await load("@/app/api/chat/route");
    const res = await post(rota, cabecalho(), body(), "http://localhost/api/chat");
    expect(await res.json()).toMatchObject({ text: "Resposta final do juiz.", source: "llm" });
    expect(cs.filter((c) => c.sintese)).toHaveLength(1);
    expect(cs).toHaveLength(4);
  });
  it("Estúdio 3D usa o juiz do conselho com a chave do usuário", async () => {
    const cs = simula();
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const j = JSON.parse(String(init.body));
      cs.push({ url, auth: String((init.headers as Record<string, string>).Authorization), modelo: j.model, sintese: false });
      return new Response(JSON.stringify({ choices: [{ message: { content: '[{"tipo":"cubo","cor":"#ff0000","x":0,"y":0,"z":0}]' } }] }), { status: 200 });
    });
    const rota = await load("@/app/api/estudio/route");
    const res = await rota.POST(new Request("http://localhost/api/estudio", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost", "x-real-ip": `10.8.0.${++n}`, ...cabecalho() }, body: JSON.stringify({ descricao: "um cubo vermelho" }) }));
    expect(cs[cs.length - 1]).toMatchObject({ auth: `Bearer ${OR}`, modelo: "nvidia/nemotron-3-ultra-550b-a55b:free" });
    expect(res.status === 200 || res.status === 502).toBe(true); // o formato da cena é validado por outro módulo
  });
});
