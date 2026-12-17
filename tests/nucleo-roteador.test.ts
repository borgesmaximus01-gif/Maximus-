import { describe, expect, it } from "vitest";
import { chaveMetrica, desresumir, estadoDe, estimar, novoStat, registrar, resumir, type Metricas } from "@/lib/nucleo/metricas";
import { INVENTARIO, priorDaChave } from "@/lib/nucleo/modelos";
import { escolher } from "@/lib/nucleo/selecao";
import { analisarIntencao } from "@/lib/nucleo/intencao";
import { compactarHistorico, economia } from "@/lib/nucleo/compactar";
import { PROVEDORES } from "@/lib/cerebroia";
import type { Membro } from "@/lib/conselho";

const k = (p: keyof typeof PROVEDORES, m: string) => chaveMetrica(PROVEDORES[p].base, m);
const ULTRA: Membro = { p: "nvidia", m: "nvidia/nemotron-3-ultra-550b-a55b" };
const GPT: Membro = { p: "groq", m: "openai/gpt-oss-120b" };
const FLASH: Membro = { p: "gemini", m: "gemini-flash-latest" };
const LIGHT: Membro = { p: "openrouter", m: "nvidia/nemotron-3.5-lightning:free" };
const KIMI3: Membro = { p: "openrouter", m: "moonshotai/kimi-k3" };

describe("métricas medidas", () => {
  it("sem chamada é 'não testado' e a estimativa é marcada como palpite", () => {
    const e = estimar(undefined, { disp: 0.8, lat: 5000, qual: 0.7 });
    expect(e).toMatchObject({ medido: false, estado: "nao_testado", amostras: 0, qual: 0.7 });
  });
  it("sucesso mede latência e disponibilidade; a medição vai tomando o lugar do palpite", () => {
    let m: Metricas = {};
    for (const ms of [1000, 1200, 800, 1000, 1000, 1000]) m = registrar(m, { k: "x|y", ok: true, ms });
    const e = estimar(m["x|y"], { disp: 0.5, lat: 30000, qual: 0.5 });
    expect(e.medido).toBe(true);
    expect(e.lat).toBeLessThan(15000);
    expect(e.disp).toBeGreaterThan(0.8);
    expect(estadoDe(m["x|y"])).toBe("ok");
  });
  it("3 falhas seguidas = indisponível; um sucesso volta a 'ok' ou 'instável'", () => {
    let m: Metricas = {};
    for (let i = 0; i < 3; i++) m = registrar(m, { k: "a|b", ok: false, ms: 100, status: 500 });
    expect(estadoDe(m["a|b"])).toBe("indisponivel");
    m = registrar(m, { k: "a|b", ok: true, ms: 900 });
    expect(m["a|b"].seqFalhas).toBe(0);
    expect(estadoDe(m["a|b"])).toBe("instavel");
  });
  it("classifica os erros: configuração (401/404), limite (429), queda (5xx) e vazio", () => {
    let m: Metricas = {};
    m = registrar(m, { k: "q", ok: false, ms: 1, status: 401 });
    m = registrar(m, { k: "q", ok: false, ms: 1, status: 429 });
    m = registrar(m, { k: "q", ok: false, ms: 1, status: 503 });
    m = registrar(m, { k: "q", ok: false, ms: 1, vazio: true });
    expect(m.q).toMatchObject({ config: 1, limite: 1, queda: 1, vazio: 1, n: 4, ok: 0 });
  });
  it("qualidade entra por evento próprio, sem contar como chamada", () => {
    let m = registrar({}, { k: "z", ok: true, ms: 0, status: -1, qualidade: 1 });
    m = registrar(m, { k: "z", ok: true, ms: 0, status: -1, qualidade: 0 });
    expect(m.z.n).toBe(0);
    expect(m.z.qn).toBe(2);
    expect(m.z.qual).toBeCloseTo(0.7, 5);
  });
  it("resumo para o servidor tem forma fixa e é reconstruído", () => {
    let m: Metricas = {};
    m = registrar(m, { k: "h|m", ok: true, ms: 2000 });
    const r = resumir(m, ["h|m", "nao|medido"]);
    expect(Object.keys(r)).toEqual(["h|m"]);
    expect(desresumir(r)["h|m"]).toMatchObject({ n: 1, ok: 1, lat: 2000 });
    expect(novoStat().n).toBe(0);
  });
  it("o catálogo marca os modelos pagos e cada um tem palpite, nunca nota medida", () => {
    expect(INVENTARIO.find((p) => p.id === "moonshotai/kimi-k3" && p.prov === "openrouter")?.pago).toBe(true);
    expect(INVENTARIO.find((p) => p.id === "nvidia/nemotron-3-ultra-550b-a55b:free")?.pago).toBe(false);
    expect(priorDaChave(k("groq", "openai/gpt-oss-120b")).qual).toBeGreaterThan(0);
  });
});

describe("seleção da combinação de modelos", () => {
  const todos = [ULTRA, GPT, FLASH, LIGHT];
  it("tarefa simples usa UM modelo; média usa cascata; complexa e crítica usam vozes em paralelo, sem usar todos sempre", () => {
    expect(escolher(todos, "simples", {})!.vozes).toHaveLength(1);
    const media = escolher(todos, "media", {})!;
    expect(media.estrategia).toBe("cascata");
    expect(media.vozes).toHaveLength(2);
    const complexa = escolher(todos, "complexa", {})!;
    expect(complexa.estrategia).toBe("paralelo");
    expect(complexa.vozes).toHaveLength(3);
    const critica = escolher(todos, "critica", {})!;
    expect(critica.estrategia).toBe("debate");
    expect(critica.vozes.length).toBeLessThanOrEqual(4);
    expect(critica.revisor).toBeDefined();
    expect(critica.revisor).not.toEqual(critica.juiz);
  });
  it("modelo pago e modelo indisponível ficam de fora, com o motivo", () => {
    let m: Metricas = {};
    for (let i = 0; i < 3; i++) m = registrar(m, { k: k("groq", GPT.m), ok: false, ms: 10, status: 500 });
    const e = escolher([KIMI3, GPT, FLASH], "complexa", m)!;
    expect(e.vozes).toEqual([FLASH]);
    expect(e.excluidos.join(" ")).toMatch(/pago/);
    expect(e.excluidos.join(" ")).toMatch(/indisponível/);
    expect(escolher([KIMI3], "simples", {})).toBeNull();
    expect(escolher([KIMI3], "simples", {}, { permitirPago: true })).not.toBeNull();
  });
  it("a medição pode desbancar o palpite: um modelo que erra e é lento cai atrás de um rápido e correto", () => {
    let m: Metricas = {};
    for (let i = 0; i < 6; i++) m = registrar(m, { k: k("nvidia", ULTRA.m), ok: i % 2 === 0, ms: 55_000, status: i % 2 ? 429 : 200 });
    for (let i = 0; i < 6; i++) m = registrar(m, { k: k("gemini", FLASH.m), ok: true, ms: 1500 });
    const sem = escolher([ULTRA, FLASH], "simples", {})!;
    const com = escolher([ULTRA, FLASH], "simples", m)!;
    expect(com.vozes[0]).toEqual(FLASH);
    expect(com.candidatos[0].est.medido).toBe(true);
    expect(sem.candidatos.every((c) => !c.est.medido)).toBe(true);
  });
});

describe("leitura de intenção (heurística local)", () => {
  it("pedido curto e direto é simples", () => expect(analisarIntencao("qual a capital da França?").complexidade).toBe("simples"));
  it("pedido indireto é reconhecido e leva à área certa", () => {
    const i = analisarIntencao("Tô sem dinheiro no fim do mês e não consigo estudar para o concurso, preciso de ajuda");
    expect(i.indireta).toBe(true);
    expect(i.dominios).toContain("aurelio");
  });
  it("pedido de várias áreas e entregáveis é complexo e o tema sensível vira crítico", () => {
    const longo = "Quero abrir um negócio de venda de e-book, preciso do posicionamento, do preço, de um plano de marketing no instagram e depois de um cronograma da semana, além disso uma planilha de custos";
    expect(["complexa", "critica"]).toContain(analisarIntencao(longo).complexidade);
    expect(analisarIntencao("Preciso decidir se vale a pena investir minhas economias num empréstimo e um contrato novo, e depois montar um plano e uma análise").complexidade).toBe("critica");
  });
});

describe("redução de tokens", () => {
  it("histórico antigo vira resumo, o recente fica inteiro e o ganho é medido", () => {
    const msgs = Array.from({ length: 30 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", content: `Mensagem ${i}. ${"texto longo de conversa ".repeat(30)}` }));
    const c = compactarHistorico(msgs, { recentes: 4, maxChars: 4000 });
    expect(c.length).toBeLessThanOrEqual(5);
    expect(c[c.length - 1].content).toBe(msgs[29].content);
    expect(c[0].content).toMatch(/Resumo da conversa anterior/);
    expect(economia(msgs, c).poupados).toBeGreaterThan(0);
  });
});
