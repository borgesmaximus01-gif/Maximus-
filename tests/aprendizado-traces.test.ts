import { afterEach, describe, expect, it, vi } from "vitest";
import { adicionarTrace, analisar, avaliarAutomatico, competenciaParaEnvio, darFeedback, gravarTraces, idDoModelo, lerTraces, registroDeTraces, somarRegistros, sugerirSkills, tarefaDoRotulo, type Entrada, type Trace } from "@/lib/aprendizado/traces";
import { cabecalhosIA, conselhoDosCabecalhos, rotearConselho, salvarConselho } from "@/lib/conselho";
import { afinidadeMedida } from "@/lib/cognicao/competencia";
import { ChatRequestSchema } from "@/lib/security";

const disco = () => { const d: Record<string, string> = {}; return { getItem: (k: string) => d[k] ?? null, setItem: (k: string, v: string) => void (d[k] = v) }; };
const ent = (p: Partial<Entrada> = {}): Entrada => ({ origem: "chat", tarefa: "codigo", pedido: "escreva uma função em python", modelos: ["groq · openai/gpt-oss-20b"], caiu: [], ferramentas: [], ms: 1200, auto: { ok: true, motivo: "x" }, ...p });
const mais = (l: Trace[], n: number, p: Partial<Entrada> = {}) => { for (let i = 0; i < n; i++) l = adicionarTrace(l, ent(p), 1000 + l.length); return l; };

describe("traces e avaliação", () => {
  it("persiste e relê (outra sessão)", () => {
    const a = disco();
    gravarTraces(mais([], 2), a);
    expect(lerTraces(a)).toHaveLength(2);
  });
  it("extrai o id do modelo e a tarefa do rótulo", () => {
    expect(idDoModelo("openrouter · nvidia/nemotron-3-ultra-550b-a55b:free")).toBe("nvidia/nemotron-3-ultra-550b-a55b:free");
    expect(idDoModelo("juiz: groq · openai/gpt-oss-120b")).toBe("openai/gpt-oss-120b");
    expect(tarefaDoRotulo("código")).toBe("codigo");
    expect(tarefaDoRotulo("qualquer")).toBe("geral");
  });
  it("avaliação automática pega falhas óbvias e não promete qualidade", () => {
    expect(avaliarAutomatico({ pedido: "x".repeat(60), resposta: "" }).ok).toBe(false);
    expect(avaliarAutomatico({ pedido: "oi", resposta: "Não consegui concluir isso." }).ok).toBe(false);
    expect(avaliarAutomatico({ pedido: "oi", resposta: "ok", parou: "limite" }).ok).toBe(false);
    expect(avaliarAutomatico({ pedido: "oi", resposta: "Resposta longa o bastante para valer.", ferramentas: [{ ok: false }, { ok: false }, { ok: true }] }).ok).toBe(false);
    expect(avaliarAutomatico({ pedido: "oi", resposta: "Resposta longa o bastante para valer." }).motivo).toMatch(/não é garantia/);
  });
  it("o feedback do dono manda sobre a avaliação automática", () => {
    let l = mais([], 1, { auto: { ok: true, motivo: "x" } });
    l = darFeedback(l, l[0].id, "ruim");
    expect(registroDeTraces(l)["openai/gpt-oss-20b"]?.codigo).toMatchObject({ ok: 0, n: 1 });
  });
});

describe("Trace Analyzer", () => {
  it("acha o melhor modelo por tarefa (mínimo de amostras), quedas, ferramentas ruins e alertas", () => {
    let l: Trace[] = [];
    l = mais(l, 4, { modelos: ["groq · bom/modelo"], auto: { ok: true, motivo: "" } });
    l = mais(l, 4, { modelos: ["groq · mau/modelo"], auto: { ok: false, motivo: "" } });
    l = mais(l, 2, { modelos: ["groq · bom/modelo"], caiu: ["openrouter · caiu/modelo"] });
    l = mais(l, 3, { origem: "agente", ferramentas: [{ nome: "ler_pagina", ok: false }], pedido: "outra coisa" });
    const a = analisar(l);
    expect(a.melhorPorTarefa.codigo).toBe("bom/modelo");
    expect(a.modelos.find((m) => m.modelo === "caiu/modelo")?.quedas).toBe(2);
    expect(a.alertas.join(" ")).toMatch(/ler_pagina falhou em 3 de 3/);
    expect(a.alertas.join(" ")).toMatch(/caiu\/modelo caiu 2 vezes/);
  });
  it("modelo com poucas amostras não vira 'melhor'", () => {
    expect(analisar(mais([], 2)).melhorPorTarefa.codigo).toBeUndefined();
  });
  it("detecta tarefa recorrente e sugere skill", () => {
    let l: Trace[] = [];
    for (const p of ["resumir o relatório semanal de vendas do canal", "resumir relatório semanal vendas canal agora", "faça o resumo do relatório semanal de vendas do canal"]) l = adicionarTrace(l, ent({ origem: "agente", agente: "royal", pedido: p, ferramentas: [{ nome: "ler_pagina", ok: true }] }), 1000 + l.length);
    l = adicionarTrace(l, ent({ origem: "agente", pedido: "calcular juros compostos de 3 anos", ferramentas: [{ nome: "calcular", ok: true }] }), 5000);
    const s = sugerirSkills(l);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ vezes: 3, agente: "royal", ferramentas: ["ler_pagina"] });
    expect(analisar(l).candidatasASkill).toHaveLength(1);
  });
});

function lsFalso() {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
}
afterEach(() => vi.unstubAllGlobals());

describe("os traces mudam as decisões futuras (roteamento)", () => {
  const membros = [{ p: "openrouter", m: "nvidia/nemotron-3-ultra-550b-a55b:free" }, { p: "openrouter", m: "qwen/qwen3-coder:free" }, { p: "groq", m: "openai/gpt-oss-120b" }, { p: "groq", m: "openai/gpt-oss-20b" }, { p: "mistral", m: "mistral-large-latest" }, { p: "openrouter", m: "google/gemma-4-31b-it:free" }];
  const conselho = () => {
    lsFalso();
    expect(salvarConselho({ chaves: { openrouter: "sk-or-v1-chave-openrouter", groq: "gsk_chave_da_groq_123", mistral: "chave-mistral-de-teste-1" }, sempre: false, rotear: true, membros } as never)).toBe(true);
    const c = conselhoDosCabecalhos(new Headers(cabecalhosIA()));
    if (!c || c === "invalido") throw new Error("esperava conselho");
    return c;
  };
  const PEDIDO = "escreva uma função em python que ordene uma lista";
  it("sem traces a ordem é a de antes; com traces, o modelo que vai bem sobe e o que cai desce", () => {
    const c = conselho();
    const antes = rotearConselho(c, PEDIDO).conselho;
    expect(antes.vozes.map((v) => v.m)).not.toContain("google/gemma-4-31b-it:free");
    expect(antes.vozes.map((v) => v.m)).toContain("qwen/qwen3-coder:free");
    // 30 execuções de código: gemma foi muito bem; qwen-coder caiu todas as vezes
    let l: Trace[] = [];
    l = mais(l, 30, { modelos: ["openrouter · google/gemma-4-31b-it:free"] });
    l = mais(l, 30, { modelos: ["groq · openai/gpt-oss-120b"], caiu: ["openrouter · qwen/qwen3-coder:free"] });
    const depois = rotearConselho(c, PEDIDO, competenciaParaEnvio(l)).conselho;
    expect(depois.vozes.map((v) => v.m)).toContain("google/gemma-4-31b-it:free");
    // o modelo que caiu 30 vezes perde pontos (mas a heurística pelo nome ainda pesa: não some por causa de amostra pequena)
    const reg = registroDeTraces(l);
    expect(afinidadeMedida("qwen/qwen3-coder:free", "codigo", reg)).toBeLessThan(afinidadeMedida("qwen/qwen3-coder:free", "codigo", {}) - 30);
    expect(afinidadeMedida("google/gemma-4-31b-it:free", "codigo", reg)).toBeGreaterThan(afinidadeMedida("google/gemma-4-31b-it:free", "codigo", {}) + 30);
    expect(depois.vozes).toContain(depois.juiz);
  });
  it("registro vindo de fora é revalidado: lixo não muda a ordem", () => {
    const c = conselho();
    const a = rotearConselho(c, PEDIDO).conselho.vozes.map((v) => v.m);
    expect(rotearConselho(c, PEDIDO, { "modelo inválido!!": { codigo: { ok: 9, n: 9, ms: 0, msN: 0 } }, x: "lixo" }).conselho.vozes.map((v) => v.m)).toEqual(a);
  });
  it("registro dos traces soma ao medido e passa pelo esquema do servidor", () => {
    let l: Trace[] = [];
    l = mais(l, 10, { modelos: ["openrouter · google/gemma-4-31b-it:free"] });
    l = mais(l, 10, { modelos: ["groq · openai/gpt-oss-120b"], caiu: ["openrouter · qwen/qwen3-coder:free"] });
    const env = competenciaParaEnvio(l)!;
    expect(env["google/gemma-4-31b-it:free"].codigo).toMatchObject({ ok: 10, n: 10 });
    expect(env["qwen/qwen3-coder:free"].codigo).toMatchObject({ ok: 0, n: 10 });
    const soma = somarRegistros({ "google/gemma-4-31b-it:free": { codigo: { ok: 1, n: 2, ms: 0, msN: 0 } } }, env);
    expect(soma["google/gemma-4-31b-it:free"].codigo).toMatchObject({ ok: 11, n: 12 });
    const p = ChatRequestSchema.safeParse({ mode: "treino", messages: [{ role: "user", content: "oi" }], competencia: env });
    expect(p.success, JSON.stringify(p.error?.issues)).toBe(true);
    expect(ChatRequestSchema.safeParse({ mode: "treino", messages: [{ role: "user", content: "oi" }], competencia: { m: { codigo: { ok: -1, n: 1, ms: 0, msN: 0 } } } }).success).toBe(false);
  });
});
