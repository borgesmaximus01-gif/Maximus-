import { describe, expect, it } from "vitest";
import { lerCron, paraCron, proximaExecucao } from "@/lib/proativo/cron";
import { alternarRotina, criarRotina, devidas, gravarAlertas, gravarRotinas, lerAlertas, lerRotinas, registrarExecucao, type Rotina } from "@/lib/proativo/rotinas";
import { devidasAgora } from "@/lib/proativo/ciclo";
import { executarRotina } from "@/lib/proativo/executar";
import { acharConflitos, emailImportante, montarDigest, CONFIG_PADRAO } from "@/lib/digest";
import { emptyState, type State } from "@/lib/store";

const d = (s: string) => new Date(s).getTime(); // horário local do ambiente de teste
const disco = () => { const m: Record<string, string> = {}; return { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => void (m[k] = v) }; };
const st = (tarefas: Partial<State["tarefas"][number]>[]): State => ({ ...emptyState(), tarefas: tarefas.map((t, i) => ({ id: `t${i}`, texto: `tarefa ${i}`, data: "2026-12-14", prio: 2 as const, feito: false, ...t })) });

describe("cron", () => {
  it("diário, semanal e mensal viram expressões válidas", () => {
    expect(paraCron({ tipo: "diaria", hora: "07:30" })).toBe("30 7 * * *");
    expect(paraCron({ tipo: "semanal", hora: "18:00", diaSemana: 5 })).toBe("0 18 * * 5");
    expect(paraCron({ tipo: "mensal", hora: "09:05", diaMes: 1 })).toBe("5 9 1 * *");
    expect(() => paraCron({ tipo: "diaria", hora: "25:00" })).toThrow();
    expect(() => lerCron("* * * *")).toThrow();
    expect(() => lerCron("61 * * * *")).toThrow();
  });
  it("calcula a próxima execução", () => {
    const base = d("2026-12-14T07:00:30");
    expect(proximaExecucao("30 7 * * *", base)).toBe(d("2026-12-14T07:30:00"));
    expect(proximaExecucao("0 7 * * *", base)).toBe(d("2026-12-15T07:00:00"));
    expect(proximaExecucao("*/15 * * * *", base)).toBe(d("2026-12-14T07:15:00"));
    expect(proximaExecucao("0 6 * * 1", base)).toBe(d("2026-12-21T06:00:00")); // segunda 6h já passou: a próxima é a da semana seguinte
  });
  it("segunda-feira 9h a partir de segunda 7h é hoje às 9h", () => {
    expect(new Date(2026, 11, 14).getDay()).toBe(1);
    expect(proximaExecucao("0 9 * * 1", d("2026-12-14T07:00:00"))).toBe(d("2026-12-14T09:00:00"));
  });
  it("mensal dia 31 pula meses curtos", () => {
    expect(proximaExecucao("0 8 31 * *", d("2026-01-31T09:00:00"))).toBe(d("2026-03-31T08:00:00"));
  });
  it("faixas, listas e passos", () => {
    expect(proximaExecucao("0 8-10/2 * * *", d("2026-12-14T08:30:00"))).toBe(d("2026-12-14T10:00:00"));
    expect(proximaExecucao("0 9 1,15 * *", d("2026-12-02T00:00:00"))).toBe(d("2026-12-15T09:00:00"));
  });
});

describe("rotinas: estado, recuperação e reinicialização", () => {
  const agora = d("2026-12-14T08:00:00");
  it("cria, valida e persiste", () => {
    const a = disco();
    const l = criarRotina([], { nome: "Atrasadas", cron: "0 9 * * *", acao: "atrasadas" }, agora);
    gravarRotinas(l, a);
    expect(lerRotinas(a)[0]).toMatchObject({ nome: "Atrasadas", ativa: true, proxima: d("2026-12-14T09:00:00") });
    expect(() => criarRotina([], { nome: "x", cron: "0 9 * * *", acao: "agente" }, agora)).toThrow();
    expect(() => criarRotina([], { nome: "x", cron: "lixo", acao: "atrasadas" }, agora)).toThrow();
  });
  it("execuções perdidas viram uma só, contadas, e a próxima parte de agora", () => {
    let l = criarRotina([], { nome: "A cada 10", cron: "*/10 * * * *", acao: "atrasadas" }, agora);
    const depois = d("2026-12-14T09:00:05"); // app ficou fechado 1 h
    const v = devidas(l, depois);
    expect(v).toHaveLength(1);
    expect(v[0].perdidas).toBe(5); // 08:10 rodará; 08:20..09:00 perdidas = 5
    const r = registrarExecucao(l, [], l[0].id, { ok: true, resumo: "ok", estado: { k: "v" } }, v[0].perdidas, depois);
    expect(r.rotinas[0].proxima).toBe(d("2026-12-14T09:10:00"));
    expect(r.rotinas[0].estado.k).toBe("v");
    expect(r.rotinas[0].ultima?.perdidas).toBe(5);
    l = alternarRotina(r.rotinas, l[0].id, depois);
    expect(devidas(l, depois + 36e5)).toHaveLength(0); // pausada não roda
  });
  it("de ponta a ponta: executa sozinha, grava alerta e estado, e uma 'reinicialização' (novo processo) continua de onde parou", async () => {
    const a = disco();
    gravarRotinas(criarRotina([], { nome: "Atrasadas", cron: "*/5 * * * *", acao: "atrasadas" }, agora), a);
    const state = st([{ texto: "Pagar boleto", data: "2026-12-10" }]);
    const t1 = d("2026-12-14T08:05:10");
    const r1 = await devidasAgora({ agora: new Date(t1), state }, a);
    expect(r1.executadas).toEqual(["Atrasadas"]);
    expect(lerAlertas(a)[0]).toMatchObject({ titulo: "Atrasada: Pagar boleto", lido: false });
    expect(lerAlertas(a)[0].detalhe).toMatch(/Sugestão: refazer hoje às/);
    const salvo = lerRotinas(a)[0];
    expect(salvo.ultima?.ok).toBe(true);
    expect(salvo.estado.avisadas).toBe("t0");
    // "reinicia": nada em memória, só o disco. Mesma tarefa NÃO gera alerta repetido.
    const r2 = await devidasAgora({ agora: new Date(d("2026-12-14T08:10:10")), state }, a);
    expect(r2.executadas).toEqual(["Atrasadas"]);
    expect(lerAlertas(a)).toHaveLength(1);
    // sem nada vencido não roda
    expect((await devidasAgora({ agora: new Date(d("2026-12-14T08:11:00")), state }, a)).executadas).toEqual([]);
  });
  it("rotina interrompida no meio (sem próxima) é reagendada", async () => {
    const a = disco();
    const [r] = criarRotina([], { nome: "X", cron: "*/5 * * * *", acao: "atrasadas" }, agora);
    gravarRotinas([{ ...r, proxima: null } as Rotina], a);
    await devidasAgora({ agora: new Date(agora + 60_000), state: st([]) }, a);
    expect(lerRotinas(a)[0].proxima).not.toBeNull();
  });
  it("ação de agente sem IA falha com motivo, nunca inventa", async () => {
    const [r] = criarRotina([], { nome: "Ag", cron: "0 9 * * *", acao: "agente", pedido: "resuma" }, agora);
    expect(await executarRotina(r, { agora: new Date(agora), state: st([]) })).toMatchObject({ ok: false });
    const ok = await executarRotina(r, { agora: new Date(agora), state: st([]), agente: async () => "Resumo pronto." });
    expect(ok).toMatchObject({ ok: true, alertas: [{ titulo: "Ag" }] });
    const erro = await executarRotina(r, { agora: new Date(agora), state: st([]), agente: async () => { throw new Error("sem chave"); } });
    expect(erro).toMatchObject({ ok: false, resumo: "sem chave" });
  });
  void gravarAlertas;
});

describe("Morning Digest", () => {
  const agora = new Date(2026, 11, 14, 7, 0);
  const ev = (titulo: string, ini: string, fim: string) => ({ titulo, inicio: ini, fim, local: "" });
  it("junta agenda, tarefas, e-mails importantes, notícias e conflitos de fontes diferentes", () => {
    const state = st([{ texto: "Treino", hora: "09:00", dur: 60, prio: 1 }, { texto: "Estudar", prio: 3 }, { texto: "Velha", data: "2026-12-01" }]);
    const dg = montarDigest({
      agora, state,
      fontes: {
        eventos: [ev("Reunião com cliente", "2026-12-14T09:30:00-03:00", "2026-12-14T10:30:00-03:00"), ev("Dentista", "2026-12-14T09:45:00-03:00", "2026-12-14T10:15:00-03:00")],
        emails: [{ de: "Banco <b@x.com>", assunto: "Fatura vence amanhã", data: "", trecho: "pague" }, { de: "Loja <promo@x.com>", assunto: "Oferta imperdível", data: "", trecho: "desconto" }],
        noticias: [{ titulo: "Manchete A", link: "", fonte: "G1" }],
      },
    });
    const md = dg.markdown;
    expect(md).toContain("Briefing de 14/12");
    expect(md).toMatch(/Treino \(prioridade alta\)/);
    expect(md).toContain("Velha");
    expect(md).toContain("Fatura vence amanhã");
    expect(md).not.toContain("Oferta imperdível");
    expect(md).toContain("Manchete A");
    expect(dg.falado.length).toBeGreaterThan(40);
    expect(dg.conflitos.some((c) => c.entre === "compromissos")).toBe(true);
  });
  it("conflito entre tarefa e compromisso do Google, e entre tarefas", () => {
    const state = st([{ texto: "Treino", hora: "10:00", dur: 60 }, { texto: "Ligação", hora: "10:30", dur: 30 }]);
    const c = acharConflitos(state, "2026-12-14", [ev("Reunião", "2026-12-14T10:15:00", "2026-12-14T11:00:00")]);
    expect(c.map((x) => x.entre).sort()).toEqual(["tarefa e compromisso", "tarefa e compromisso", "tarefas"]);
  });
  it("fonte não conectada aparece como tal; seção desligada some", () => {
    const dg = montarDigest({ agora, state: st([]), config: { ...CONFIG_PADRAO, noticias: false } });
    expect(dg.markdown).toContain("Google Calendar não conectado");
    expect(dg.markdown).toContain("Gmail não conectado");
    expect(dg.markdown).not.toContain("## Notícias");
  });
  it("importância do e-mail é por palavras e descarta promoção", () => {
    expect(emailImportante({ de: "a", assunto: "Prazo final", data: "", trecho: "" })).toBe(true);
    expect(emailImportante({ de: "news@x", assunto: "Newsletter: prazo de ofertas", data: "", trecho: "" })).toBe(false);
  });
});
