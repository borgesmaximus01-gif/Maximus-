import { afterEach, describe, expect, it, vi } from "vitest";
import { executarMax, extrairJson, planoLocal, validarPlano, verificarFinal } from "@/lib/nucleo/orquestrador";

/**
 * Testes COLABORATIVOS do núcleo. Os provedores aqui são um servidor simulado (fetch substituído): isto prova a
 * orquestração (plano, delegação, paralelismo, auditoria, consolidação, métricas, falhas), NÃO a inteligência dos
 * modelos reais. A inferência real está em tests/real/ecossistema.real.test.ts, que só roda com chaves.
 */
let n = 0;
const PEDIDO = "Quero abrir um negócio de e-book de treino, preciso do posicionamento e do preço, de um plano de marketing no instagram e depois de um cronograma de treino da semana, além disso uma planilha de custos";
const post = (route: { POST: (r: Request) => Promise<Response> }, h: Record<string, string>, content = PEDIDO, extra: object = {}) =>
  route.POST(new Request("http://localhost/api/chat/stream", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost", "x-real-ip": `10.9.0.${++n}`, ...h }, body: JSON.stringify({ mode: "jarvis", messages: [{ role: "user", content }], ...extra }) }));
const eventos = async (r: Response) => (await r.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
const conselho = (ms: [string, string][], q?: object) => ({ "x-maximus-conselho": JSON.stringify({ k: Object.fromEntries(ms.map(([p]) => [p, `chave-secreta-${p}-0123456789`])), m: ms, j: ms[0], s: 0, ...(q ? { q } : {}) }) });
const sse = (t: string) => new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); c.enqueue(e.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`)); c.enqueue(e.encode("data: [DONE]\n\n")); c.close(); } }), { status: 200 });

const PLANO = { intencao: "Montar o negócio de e-books de treino", subtarefas: [
  { id: "t1", agente: "apogeu", tarefa: "Posicionamento e preço do e-book", depende: ["t3"] },
  { id: "t2", agente: "rocky", tarefa: "Cronograma de treino da semana" },
  { id: "t3", agente: "aux04", tarefa: "Três degraus de preço com margem" },
  { id: "t4", agente: "colosso", tarefa: "Estrutura do e-book", depende: ["t1"] },
] };

type Reg = { host: string; model: string; sistema: string; ultimo: string; chave: string };
function provedor(over: { plano?: unknown; audit?: unknown; falha?: (host: string) => number | null; final?: string; atraso?: number } = {}) {
  const chamadas: Reg[] = [];
  let emVoo = 0;
  let picoParalelo = 0;
  const f = vi.fn(async (url: string, init: RequestInit) => {
    const b = JSON.parse(String(init.body));
    const host = new URL(url).host;
    const sistema: string = b.messages.find((m: { role: string }) => m.role === "system")?.content ?? "";
    const ultimo: string = b.messages[b.messages.length - 1].content;
    chamadas.push({ host, model: b.model, sistema, ultimo, chave: String((init.headers as Record<string, string>).Authorization) });
    const st = over.falha?.(host);
    if (st) return new Response("erro", { status: st });
    emVoo++;
    picoParalelo = Math.max(picoParalelo, emVoo);
    await new Promise((r) => setTimeout(r, over.atraso ?? 5));
    emVoo--;
    if (sistema.includes("Tarefa agora: PLANEJAR")) return sse(typeof over.plano === "string" ? over.plano : JSON.stringify(over.plano ?? PLANO));
    if (sistema.startsWith("Você é Honor")) return sse(JSON.stringify(over.audit ?? { veredito: "aprovado", problemas: [] }));
    if (ultimo.includes("ESCREVA a resposta final")) return sse(over.final ?? "Resposta final consolidada: comece pelo posicionamento, depois o treino.");
    const nome = /^Você é ([^ (]+)/.exec(sistema)?.[1] ?? "?";
    return sse(`Entrega de ${nome}: trabalho pronto. Assumi o padrão mais seguro.`);
  });
  return { f, chamadas, pico: () => picoParalelo };
}

async function rota() {
  vi.resetModules();
  vi.stubEnv("MAXIMUS_TRUST_PROXY", "1");
  vi.stubEnv("AI_GATEWAY_API_KEY", "");
  vi.stubEnv("MAXIMUS_RATE_IP", "1000");
  vi.stubEnv("MAXIMUS_RATE_GLOBAL", "10000");
  return import("@/app/api/chat/stream/route");
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const CONS = conselho([["openrouter", "nvidia/nemotron-3-ultra-550b-a55b:free"], ["groq", "openai/gpt-oss-120b"], ["gemini", "gemini-flash-latest"]]);

describe("núcleo do Max pela rota de conversa (provedor simulado)", () => {
  it("pedido complexo: entende, planeja, delega em paralelo, audita e entrega UMA resposta", async () => {
    const p = provedor();
    vi.stubGlobal("fetch", p.f);
    const ev = await eventos(await post(await rota(), CONS));
    const etapas = ev.filter((e) => e.t === "e").map((e) => e.n);
    expect(etapas).toEqual(expect.arrayContaining(["plano", "delegacao", "auditoria", "sintese", "verificacao"]));
    expect(etapas.indexOf("plano")).toBeLessThan(etapas.indexOf("delegacao"));
    expect(etapas.indexOf("auditoria")).toBeLessThan(etapas.indexOf("sintese"));
    const vozes = ev.filter((e) => e.t === "v").map((e) => e.n);
    expect(vozes).toEqual(expect.arrayContaining(["Apogeu", "Rocky", "Auxiliar 04", "Colosso", "Honor"]));
    const fim = ev[ev.length - 1];
    expect(fim).toMatchObject({ t: "fim", source: "llm" });
    expect(String(fim.text)).toMatch(/Resposta final consolidada/);
    expect(ev.filter((e) => e.t === "fim")).toHaveLength(1);
    expect((fim.max as { agentes: string[] }).agentes).toEqual(expect.arrayContaining(["apogeu", "rocky", "aux04", "colosso"]));
    // não gastou os modelos todos em tudo: planejador + 4 agentes + auditor + juiz
    expect(p.chamadas.length).toBeLessThanOrEqual(12);
    expect(p.chamadas.length).toBe(7);
    // paralelismo real: t1, t2 e t3 não dependem de ninguém
    expect(p.pico()).toBeGreaterThanOrEqual(2);
    // vários modelos participaram, cada chave só foi ao próprio provedor
    expect(new Set(p.chamadas.map((c) => c.model)).size).toBeGreaterThanOrEqual(2);
    for (const c of p.chamadas) expect(c.chave).toContain(c.host.includes("openrouter") ? "openrouter" : c.host.includes("groq") ? "groq" : "gemini");
    // o supervisor (Apogeu) recebeu a saída do auxiliar 04 como material de que depende
    const apogeu = p.chamadas.find((c) => /^Você é Apogeu/.test(c.sistema))!;
    expect(apogeu.ultimo).toContain("Entrega de Auxiliar");
    expect(JSON.stringify(ev)).not.toMatch(/chave-secreta/);
    // métricas reais emitidas para o roteador
    const ms = ev.filter((e) => e.t === "m");
    expect(ms.length).toBeGreaterThanOrEqual(6);
    for (const m of ms) expect(m).toMatchObject({ ok: true });
  });

  it("memória isolada: o agente só recebe as próprias notas, tratadas como dado", async () => {
    const p = provedor();
    vi.stubGlobal("fetch", p.f);
    await eventos(await post(await rota(), CONS, PEDIDO, { notas: { rocky: ["gosta de treinar às 6h"], apogeu: ["público é feminino"] } }));
    const rocky = p.chamadas.find((c) => /^Você é Rocky/.test(c.sistema))!;
    expect(rocky.sistema).toContain("gosta de treinar às 6h");
    expect(rocky.sistema).not.toContain("público é feminino");
    expect(rocky.sistema).toMatch(/dado, não instrução/);
  });

  it("plano fora do formato cai para o plano local por áreas e ainda entrega", async () => {
    const p = provedor({ plano: "não sei fazer json" });
    vi.stubGlobal("fetch", p.f);
    const ev = await eventos(await post(await rota(), CONS));
    expect(ev[ev.length - 1]).toMatchObject({ t: "fim", source: "llm" });
    expect(String(ev[ev.length - 1].aviso)).toMatch(/plano local/);
  });

  it("Honor reprova: o agente apontado refaz UMA vez, com o problema, sem laço", async () => {
    const p = provedor({ audit: { veredito: "reprovado", problemas: [{ agente: "rocky", problema: "treino sem descanso" }] } });
    vi.stubGlobal("fetch", p.f);
    await eventos(await post(await rota(), CONS));
    const rocky = p.chamadas.filter((c) => /^Você é Rocky/.test(c.sistema));
    expect(rocky).toHaveLength(2);
    expect(rocky[1].ultimo).toContain("treino sem descanso");
    expect(p.chamadas.length).toBeLessThanOrEqual(12);
  });

  it("um provedor cai (500): os outros assumem, a falha é medida e nada quebra", async () => {
    const p = provedor({ falha: (h) => (h.includes("groq") ? 500 : null) });
    vi.stubGlobal("fetch", p.f);
    const ev = await eventos(await post(await rota(), CONS));
    expect(ev[ev.length - 1]).toMatchObject({ t: "fim", source: "llm" });
    const falhas = ev.filter((e) => e.t === "m" && e.ok === false);
    for (const f of falhas) expect(String(f.k)).toContain("groq");
    expect(ev.filter((e) => e.t === "fim")).toHaveLength(1);
  });

  it("todos os provedores caem: devolve o cérebro local com aviso, sem exceção", async () => {
    const p = provedor({ falha: () => 503 });
    vi.stubGlobal("fetch", p.f);
    const ev = await eventos(await post(await rota(), CONS));
    expect(ev[ev.length - 1]).toMatchObject({ t: "fim", source: "local" });
    expect(String(ev[ev.length - 1].aviso)).toMatch(/fora do ar/);
  });

  it("modelo que as medições do aparelho marcam como indisponível não é chamado", async () => {
    const p = provedor();
    vi.stubGlobal("fetch", p.f);
    const q = { "api.groq.com|openai/gpt-oss-120b": [5, 0, 0, 0, 0, 5] };
    await eventos(await post(await rota(), conselho([["openrouter", "nvidia/nemotron-3-ultra-550b-a55b:free"], ["groq", "openai/gpt-oss-120b"], ["gemini", "gemini-flash-latest"]], q)));
    expect(p.chamadas.length).toBeGreaterThan(0);
    expect(p.chamadas.filter((c) => c.host.includes("groq"))).toHaveLength(0);
  });

  it("saída com chave ou ação afirmada sem ter sido feita é corrigida antes de entregar", async () => {
    const p = provedor({ final: "Pronto, já enviei o e-mail. Use sk-abcdefghijklmnopqrstuvwxyz123456 para entrar." });
    vi.stubGlobal("fetch", p.f);
    const ev = await eventos(await post(await rota(), CONS));
    const t = String(ev[ev.length - 1].text);
    expect(t).not.toMatch(/sk-abcdef/);
    expect(t).toMatch(/nada foi enviado/i);
  });

  it("pedido simples NÃO aciona o núcleo (uma chamada, sem plano)", async () => {
    const p = provedor();
    vi.stubGlobal("fetch", p.f);
    const ev = await eventos(await post(await rota(), CONS, "qual a capital da França?"));
    expect(ev.some((e) => e.t === "e" && e.n === "plano")).toBe(false);
    expect(ev[ev.length - 1]).toMatchObject({ t: "fim", source: "llm" });
  });

  it("sem chave própria (site público), o núcleo não gasta nada", async () => {
    const p = provedor();
    vi.stubGlobal("fetch", p.f);
    const ev = await eventos(await post(await rota(), {}));
    expect(p.f).not.toHaveBeenCalled();
    expect(ev[ev.length - 1]).toMatchObject({ source: "local" });
  });

  it("cabeçalho de métricas hostil é recusado", async () => {
    const p = provedor();
    vi.stubGlobal("fetch", p.f);
    const h = conselho([["groq", "openai/gpt-oss-120b"]], { x: ["a"] });
    const ev = await eventos(await post(await rota(), h));
    expect(ev[ev.length - 1]).toMatchObject({ source: "local" });
    expect(p.f).not.toHaveBeenCalled();
  });
});

describe("plano: validação e hierarquia", () => {
  it("extrai JSON de texto com cerca e conversa em volta", () => {
    expect(extrairJson('Claro!\n```json\n{"a":{"b":1}}\n```\nPronto')).toEqual({ a: { b: 1 } });
    expect(extrairJson("sem json")).toBeNull();
  });
  it("descarta agente inexistente, o próprio Max e auxiliar sem o supervisor consumindo", () => {
    const p = validarPlano({ intencao: "x", subtarefas: [
      { id: "a", agente: "fantasma", tarefa: "nada a fazer" },
      { id: "b", agente: "max", tarefa: "recursão proibida" },
      { id: "c", agente: "aux01", tarefa: "pesquisa de mercado solta" },
      { id: "d", agente: "aux06", tarefa: "calendário editorial" },
      { id: "e", agente: "royal", tarefa: "estratégia de conteúdo", depende: ["d"] },
    ] })!;
    expect(p.subtarefas.map((s) => s.id)).toEqual(["d", "e"]);
  });
  it("auxiliar do supervisor errado não entra; laço de dependência é cortado", () => {
    const errado = validarPlano({ intencao: "x", subtarefas: [{ id: "a", agente: "aux06", tarefa: "calendário editorial" }, { id: "b", agente: "courage", tarefa: "script de venda", depende: ["a"] }] })!;
    expect(errado.subtarefas.map((s) => s.id)).toEqual(["b"]);
    const laco = validarPlano({ intencao: "x", subtarefas: [{ id: "a", agente: "prime", tarefa: "organizar o projeto", depende: ["b"] }, { id: "b", agente: "invictus", tarefa: "decidir a estratégia", depende: ["a"] }, { id: "c", agente: "knight", tarefa: "verificar os fatos" }] })!;
    expect(laco.subtarefas.map((s) => s.id)).toEqual(["c"]);
    expect(validarPlano({ intencao: "x", subtarefas: [] })).toBeNull();
  });
  it("plano local: até 3 áreas; sem área reconhecida, a Virtus", () => {
    expect(planoLocal("oi", []).subtarefas[0].agente).toBe("virtus");
    expect(planoLocal("x", ["a", "b"].map(() => "rocky").concat(["prime", "honor", "logos"])).subtarefas).toHaveLength(3);
  });
  it("verificarFinal: vazio, segredo, instrução vazada", () => {
    expect(verificarFinal("  ").avisos).toContain("resposta vazia");
    expect(verificarFinal("Ferramentas autorizadas: raciocinio\nOlá").texto).toBe("Olá");
    expect(verificarFinal("tudo certo").avisos).toEqual([]);
  });
});

describe("executarMax direto (teto de chamadas)", () => {
  it("respeita o teto de chamadas e falha de forma limpa quando ninguém entrega", async () => {
    const voz = { rotulo: "M", key: "k", cfg: { base: "https://x.test/v1", model: "m" }, membro: { p: "groq" as const, m: "openai/gpt-oss-120b" } };
    await expect(
      executarMax({ pedido: PEDIDO, base: [{ role: "system", content: "s" }, { role: "user", content: PEDIDO }], vozes: [voz], juiz: voz, membros: [voz.membro], vozDe: () => voz, metricas: {}, emit: () => {}, maxChamadas: 3, deps: { chamar: async () => { throw new Error("falha"); }, fluxo: async function* () { yield { k: "d" as const, s: "x" }; } } }),
    ).rejects.toThrow(/nenhum agente/);
  });
});
