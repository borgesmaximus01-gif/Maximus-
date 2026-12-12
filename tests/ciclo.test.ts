import { describe, expect, it, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { faseDe } from "@/lib/ciclo/janela";
import { MODELOS_GRATIS, PAPEIS, PAPEL, cadeiaDoAgente } from "@/lib/ciclo/roster";
import { abrir, chaveDe, encadear, selar, verificar, GENESIS, type Entrada } from "@/lib/ciclo/log";
import { Armazem } from "@/lib/ciclo/armazem";
import { tick, type Deps } from "@/lib/ciclo/orquestrador";
import { inferirReal, mesmoModelo, type Inferir, type Resposta } from "@/lib/ciclo/inferencia";
import { extrairJson } from "@/lib/ciclo/texto";
import type { Controle, Tarefa } from "@/lib/ciclo/tipos";
import type { Modelo } from "@/lib/ciclo/roster";

const CHAVE = "ab".repeat(32);
const ENV = { OPENROUTER_API_KEY: "sk-or-teste-12345678", GROQ_API_KEY: "gsk_teste_12345678", GEMINI_API_KEY: "gem-teste-12345678", NVIDIA_API_KEY: "nvapi-teste-12345678" };
const TRABALHO = new Date("2026-12-12T15:00:00Z"); // 12:00 em São Paulo
const APRENDER = new Date("2026-12-12T06:30:00Z"); // 03:30 em São Paulo
const LIVRE: Controle = { pausado: false, cancelarTudo: false, cancelar: [] };

let dir: string;
beforeEach(() => (dir = fs.mkdtempSync(path.join(os.tmpdir(), "ciclo-"))));
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const tarefa = (o: Partial<Tarefa> & { id: string; agente: string }): Tarefa => ({ pedido: "Faça X", criada: "2026-12-12T00:00:00Z", origem: "dono", profundidade: 0, critica: false, status: "pendente", passos: 0, revisoes: 0, filhos: 0, ...o });

/** Inferência falsa que se comporta como a real: escolhe o 1º modelo da cadeia (evitando o do autor) e devolve o modelo "real". */
function falsa(resp: (p: Parameters<Inferir>[0], m: Modelo) => string) {
  const chamadas: Parameters<Inferir>[0][] = [];
  const inferir: Inferir = async (p) => {
    chamadas.push(p);
    const ok = p.evitar ? p.cadeia.filter((m) => !mesmoModelo(m.m, p.evitar!)) : p.cadeia;
    const m = (ok.length ? ok : p.cadeia)[0];
    const r: Resposta = { ok: true, texto: resp(p, m), modelo: { provedor: m.p, pedido: m.m, real: m.m }, tentativas: [m], fallback: [], tokens: { entrada: 10, saida: 5 }, ms: 3, independente: p.evitar ? ok.length > 0 : undefined };
    return r;
  };
  return { inferir, chamadas };
}
const mk = (quando: Date, inferir: Inferir, o: { env?: Record<string, string>; controle?: Controle; cfg?: object; aberto?: boolean } = {}) => {
  if (o.cfg) fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(o.cfg));
  const armazem = new Armazem(dir, o.aberto ? undefined : chaveDe(CHAVE), o.aberto);
  const deps: Deps = { agora: () => quando, armazem, inferir, controle: async () => o.controle ?? LIVRE, env: o.env ?? ENV };
  return { armazem, deps };
};
const json = (o: object) => JSON.stringify(o);

describe("janela de 22 h de trabalho e 2 h de aprendizado", () => {
  it("em um dia inteiro há exatamente 120 min de aprendizado e 1320 de trabalho", () => {
    let ap = 0;
    let tr = 0;
    for (let m = 0; m < 1440; m++) (faseDe(new Date(Date.UTC(2026, 11, 12, 3, 0) + m * 60_000)).fase === "aprendizado" ? ap++ : tr++);
    expect({ ap, tr }).toEqual({ ap: 120, tr: 1320 });
  });
  it("respeita o fuso e o limite exato", () => {
    expect(faseDe(new Date("2026-12-12T06:00:00Z")).fase).toBe("aprendizado"); // 03:00 SP
    expect(faseDe(new Date("2026-12-12T07:59:00Z")).fase).toBe("aprendizado");
    expect(faseDe(new Date("2026-12-12T08:00:00Z")).fase).toBe("trabalho"); // 05:00 SP
    expect(faseDe(new Date("2026-12-12T05:59:00Z")).fase).toBe("trabalho");
  });
  it("o descanso pode atravessar a meia-noite", () => {
    const cfg = { fuso: "America/Sao_Paulo", descansoInicio: 23 * 60, descansoMin: 120 };
    expect(faseDe(new Date("2026-12-13T02:30:00Z"), cfg).fase).toBe("aprendizado"); // 23:30 SP
    expect(faseDe(new Date("2026-12-13T03:30:00Z"), cfg).fase).toBe("aprendizado"); // 00:30 SP
    expect(faseDe(new Date("2026-12-13T05:30:00Z"), cfg).fase).toBe("trabalho"); // 02:30 SP
  });
});

describe("os 53 agentes", () => {
  it("são 53: Max, 26 nomeados e 26 auxiliares com o superior certo", () => {
    expect(PAPEIS).toHaveLength(53);
    expect(PAPEIS.filter((p) => !p.auxiliar)).toHaveLength(27);
    const sup = (a: number, b: number) => new Set(PAPEIS.filter((p) => p.auxiliar && Number(p.id.slice(3)) >= a && Number(p.id.slice(3)) <= b).map((p) => p.superior));
    expect([...sup(1, 5)]).toEqual(["apogeu"]);
    expect([...sup(6, 10)]).toEqual(["royal"]);
    expect([...sup(11, 15)]).toEqual(["courage"]);
    expect([...sup(16, 20)]).toEqual(["spartacus"]);
    expect([...sup(21, 25)]).toEqual(["colosso"]);
    expect([...sup(26, 26)]).toEqual(["prime"]);
    expect(new Set(PAPEIS.map((p) => p.id)).size).toBe(53);
  });
  it("só usam modelos grátis e nem todos pensam com o mesmo modelo", () => {
    const livres = new Set(MODELOS_GRATIS.map((m) => `${m.p}/${m.m}`));
    for (const p of PAPEIS) expect(cadeiaDoAgente(p.id).every((m) => livres.has(`${m.p}/${m.m}`))).toBe(true);
    expect(MODELOS_GRATIS.every((m) => !/kimi-k3|deepseek|thinking/.test(m.m))).toBe(true);
    expect(new Set(PAPEIS.map((p) => cadeiaDoAgente(p.id)[0].m)).size).toBeGreaterThanOrEqual(4);
    expect(cadeiaDoAgente("honor")).toEqual(cadeiaDoAgente("honor")); // estável
  });
});

describe("log encadeado e selado", () => {
  const mkE = (n: number): Entrada[] => {
    const out: Entrada[] = [];
    let ult = { seq: 0, hash: GENESIS };
    for (let i = 0; i < n; i++) {
      const e = encadear({ tick: "t", tipo: "acao", fase: "trabalho", agente: "max", decisao: { quem: "max", porque: "x" }, resultado: "ok" }, ult, `2026-12-12T00:0${i}:00Z`);
      out.push(e);
      ult = { seq: e.seq, hash: e.hash };
    }
    return out;
  };
  it("verifica uma corrente íntegra e acusa edição, remoção e reordenação", () => {
    const es = mkE(4);
    expect(verificar(es)).toEqual({ ok: true, n: 4 });
    expect(verificar(es.map((e, i) => (i === 1 ? { ...e, agente: "honor" } : e))).ok).toBe(false);
    expect(verificar([es[0], es[2], es[3]]).ok).toBe(false);
    expect(verificar([es[1], es[0], es[2]]).ok).toBe(false);
  });
  it("sela e abre; chave errada não abre", () => {
    const s = selar({ saida: "segredo" }, chaveDe(CHAVE)!);
    expect(s).not.toContain("segredo");
    expect(abrir(s, chaveDe(CHAVE)!)).toEqual({ saida: "segredo" });
    expect(() => abrir(s, chaveDe("cd".repeat(32))!)).toThrow();
  });
  it("o armazém recusa gravar sem chave e sem liberação", () => {
    expect(() => new Armazem(dir)).toThrow(/MAXIMUS_CICLO_CHAVE/);
  });
});

describe("fase de trabalho", () => {
  it("executa a tarefa do dono, registra o modelo REAL, a justificativa e os hashes", async () => {
    const { inferir, chamadas } = falsa(() => json({ resultado: "ENTREGA-SECRETA", justificativa: "porque sim", critico: false, delegar: null }));
    const { armazem, deps } = mk(TRABALHO, inferir);
    armazem.salvarTarefas([tarefa({ id: "t1", agente: "maestro" })]);
    const r = await tick(deps);
    expect(r.situacao).toBe("executado");
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].cadeia[0]).toEqual(cadeiaDoAgente("maestro")[0]);
    const [e] = armazem.logsDoAgente("maestro");
    expect(e).toMatchObject({ tipo: "acao", agente: "maestro", tarefa: "t1", resultado: "ok", modelo: { real: cadeiaDoAgente("maestro")[0].m } });
    expect(e.entrada?.hash).toHaveLength(64);
    expect(armazem.corpoDe(e)).toMatchObject({ saida: "ENTREGA-SECRETA", justificativa: "porque sim" });
    expect(armazem.tarefas()[0].status).toBe("concluida");
    expect(armazem.verificar().ok).toBe(true);
  });
  it("nada em texto aberto no disco: log, tarefas e memória ficam selados", async () => {
    const { inferir } = falsa(() => json({ resultado: "ENTREGA-SECRETA", justificativa: "JUSTIFICATIVA-SECRETA" }));
    const { armazem, deps } = mk(TRABALHO, inferir);
    armazem.salvarTarefas([tarefa({ id: "t1", agente: "maestro", pedido: "PEDIDO-SECRETO" })]);
    await tick(deps);
    const todos = fs.readdirSync(dir, { recursive: true, encoding: "utf8" }).map((f) => path.join(dir, f)).filter((f) => fs.statSync(f).isFile());
    const texto = todos.map((f) => fs.readFileSync(f, "utf8")).join("\n");
    expect(texto).not.toMatch(/SECRETA|SECRETO/);
    expect(texto).not.toContain(ENV.GROQ_API_KEY);
  });
  it("na fase de aprendizado NÃO executa trabalho novo", async () => {
    const { inferir, chamadas } = falsa(() => json({ resultado: "x", justificativa: "y" }));
    const { armazem, deps } = mk(APRENDER, inferir);
    armazem.salvarTarefas([tarefa({ id: "t1", agente: "maestro" })]);
    const r = await tick(deps);
    expect(r.fase).toBe("aprendizado");
    expect(armazem.tarefas()[0].status).toBe("pendente");
    expect(chamadas).toHaveLength(0);
  });
  it("sem chave de nenhum provedor: registra bloqueio e NÃO inventa resultado", async () => {
    const { inferir, chamadas } = falsa(() => "x");
    const { armazem, deps } = mk(TRABALHO, inferir, { env: {} });
    armazem.salvarTarefas([tarefa({ id: "t1", agente: "maestro" })]);
    await tick(deps);
    expect(chamadas).toHaveLength(0);
    expect(armazem.tarefas()[0].status).toBe("pendente");
    expect(armazem.tarefas()[0].resultado).toBeUndefined();
    expect(armazem.logsDoAgente("maestro")[0]).toMatchObject({ tipo: "bloqueio", resultado: "bloqueado" });
  });
  it("tarefa crítica é revisada por Honor com modelo DIFERENTE do autor; reprovação volta ao autor e depois aprova", async () => {
    let rev = 0;
    const { inferir, chamadas } = falsa((p) => {
      if (/revisor independente/.test(p.messages[0].content)) return json(++rev === 1 ? { veredito: "reprovado", justificativa: "faltou fonte", feedback: "cite a fonte" } : { veredito: "aprovado", justificativa: "ok", feedback: "" });
      return json({ resultado: /cite a fonte/.test(p.messages[1].content) ? "com fonte" : "sem fonte", justificativa: "j", critico: false });
    });
    const { armazem, deps } = mk(TRABALHO, inferir);
    armazem.salvarTarefas([tarefa({ id: "t1", agente: "sentinela", critica: true })]);
    for (let i = 0; i < 4; i++) await tick(deps);
    const t = armazem.tarefas()[0];
    expect(t.status).toBe("concluida");
    expect(t.revisoes).toBe(1);
    expect(t.resultado).toBe("com fonte");
    const revs = armazem.todosLogs().filter((e) => e.tipo === "revisao");
    expect(revs.map((e) => e.resultado)).toEqual(["rejeitado", "ok"]);
    expect(revs.every((e) => e.agente === "honor")).toBe(true);
    const chamadaRev = chamadas.find((c) => /revisor independente/.test(c.messages[0].content))!;
    expect(chamadaRev.evitar).toBe(cadeiaDoAgente("sentinela")[0].m);
    expect(revs[0].modelo!.real).not.toBe(cadeiaDoAgente("sentinela")[0].m);
    expect(armazem.verificar().ok).toBe(true);
  });
  it("Honor não revisa a si mesmo: a revisão de Honor vai para Sentinela", async () => {
    const { inferir } = falsa((p) => (/revisor independente/.test(p.messages[0].content) ? json({ veredito: "aprovado", justificativa: "ok" }) : json({ resultado: "r", justificativa: "j", critico: true })));
    const { armazem, deps } = mk(TRABALHO, inferir);
    armazem.salvarTarefas([tarefa({ id: "t1", agente: "honor" })]);
    await tick(deps);
    await tick(deps);
    expect(armazem.todosLogs().find((e) => e.tipo === "revisao")!.agente).toBe("sentinela");
  });
  it("revisão ilegível conta como NÃO aprovada", async () => {
    const { inferir } = falsa((p) => (/revisor independente/.test(p.messages[0].content) ? "blá blá sem json" : json({ resultado: "r", justificativa: "j", critico: true })));
    const { armazem, deps } = mk(TRABALHO, inferir);
    armazem.salvarTarefas([tarefa({ id: "t1", agente: "maestro" })]);
    await tick(deps);
    await tick(deps);
    expect(armazem.tarefas()[0].status).toBe("revisar");
  });
});

describe("limites, idempotência e prevenção de laço", () => {
  it("a cota diária global interrompe o ciclo", async () => {
    const { inferir, chamadas } = falsa(() => json({ resultado: "r", justificativa: "j" }));
    const { armazem, deps } = mk(TRABALHO, inferir, { cfg: { chamadasDia: 2 } });
    armazem.salvarTarefas(["a", "b", "c", "d"].map((x, i) => tarefa({ id: x, agente: ["maestro", "prime", "logos", "elo"][i] })));
    const r = await tick(deps);
    expect(chamadas).toHaveLength(2);
    expect(r.situacao).toBe("sem_cota");
    expect(armazem.estado.chamadasHoje).toBe(2);
  });
  it("a cota por agente e por provedor é respeitada", async () => {
    const { inferir, chamadas } = falsa(() => json({ resultado: "r", justificativa: "j" }));
    const { armazem, deps } = mk(TRABALHO, inferir, { cfg: { chamadasPorAgenteDia: 1 } });
    armazem.salvarTarefas([tarefa({ id: "a", agente: "maestro" }), tarefa({ id: "b", agente: "maestro" })]);
    await tick(deps);
    expect(chamadas).toHaveLength(1);
    const prov = cadeiaDoAgente("prime")[0].p;
    const k = mk(TRABALHO, inferir, { cfg: { chamadasPorProvedorDia: { [prov]: 0, openrouter: 0, groq: 0, gemini: 0, nvidia: 0 } } });
    k.armazem.salvarTarefas([tarefa({ id: "z", agente: "prime" })]);
    const antes = chamadas.length;
    await tick(k.deps);
    expect(chamadas.length).toBe(antes);
  });
  it("o contador de cotas zera no dia seguinte", async () => {
    const { inferir } = falsa(() => json({ resultado: "r", justificativa: "j" }));
    const a = mk(TRABALHO, inferir);
    a.armazem.salvarTarefas([tarefa({ id: "a", agente: "maestro" })]);
    await tick(a.deps);
    expect(a.armazem.estado.chamadasHoje).toBe(1);
    const b = mk(new Date(TRABALHO.getTime() + 24 * 3600_000), inferir);
    await tick(b.deps);
    expect(b.armazem.estado.chamadasHoje).toBe(0);
  });
  it("idempotência: um passo já feito não é refeito (reexecução do mesmo agendamento)", async () => {
    const { inferir, chamadas } = falsa(() => json({ resultado: "r", justificativa: "j" }));
    const { armazem, deps } = mk(TRABALHO, inferir);
    armazem.salvarTarefas([tarefa({ id: "t1", agente: "maestro" })]);
    armazem.estado.feitos = ["t1:exec:0:0"];
    await tick(deps);
    expect(chamadas).toHaveLength(0);
  });
  it("três saídas idênticas seguidas suspendem o agente e abortam a tarefa", async () => {
    const { inferir } = falsa(() => json({ resultado: "mesma coisa", justificativa: "j" }));
    const { armazem, deps } = mk(TRABALHO, inferir);
    armazem.salvarTarefas(["a", "b", "c", "d"].map((x) => tarefa({ id: x, agente: "maestro" })));
    await tick(deps);
    expect(armazem.estado.suspensos.maestro).toBeTruthy();
    expect(armazem.todosLogs().some((e) => e.tipo === "suspensao" && e.agente === "maestro")).toBe(true);
    expect(armazem.tarefas().find((t) => t.id === "d")!.status).toBe("pendente"); // suspenso: não gasta mais cota
  });
  it("delegação respeita profundidade máxima e agente inexistente", async () => {
    let n = 0;
    const { inferir } = falsa(() => json({ resultado: `r${++n}`, justificativa: "j", delegar: { agente: n === 1 ? "inexistente" : "prime", pedido: "continue" } }));
    const { armazem, deps } = mk(TRABALHO, inferir, { cfg: { profundidadeMax: 1 } });
    armazem.salvarTarefas([tarefa({ id: "raiz", agente: "maestro" })]);
    for (let i = 0; i < 5; i++) await tick(deps);
    const dels = armazem.todosLogs().filter((e) => e.tipo === "delegacao");
    expect(dels[0]).toMatchObject({ resultado: "recusado" });
    expect(dels[0].decisao.porque).toMatch(/inexistente/);
    expect(Math.max(...armazem.tarefas().map((t) => t.profundidade))).toBeLessThanOrEqual(1);
  });
  it("limite de passos por tarefa aborta (prevenção de laço)", async () => {
    const { inferir } = falsa((p) => (/revisor independente/.test(p.messages[0].content) ? json({ veredito: "reprovado", justificativa: "x", feedback: "f" }) : json({ resultado: "r" + Math.random(), justificativa: "j", critico: true })));
    const { armazem, deps } = mk(TRABALHO, inferir, { cfg: { passosPorTarefa: 3, revisoesMax: 4 } });
    armazem.salvarTarefas([tarefa({ id: "t", agente: "maestro" })]);
    for (let i = 0; i < 6; i++) await tick(deps);
    expect(["abortada", "reprovada"]).toContain(armazem.tarefas()[0].status);
    expect(armazem.tarefas()[0].passos).toBeLessThanOrEqual(3);
  });
});

describe("controle do proprietário", () => {
  it("pausado: nenhuma chamada e o log registra", async () => {
    const { inferir, chamadas } = falsa(() => "x");
    const { armazem, deps } = mk(TRABALHO, inferir, { controle: { ...LIVRE, pausado: true, motivo: "viagem" } });
    armazem.salvarTarefas([tarefa({ id: "t1", agente: "maestro" })]);
    const r = await tick(deps);
    expect(r.situacao).toBe("pausado");
    expect(chamadas).toHaveLength(0);
    expect(armazem.todosLogs()[0]).toMatchObject({ tipo: "controle", decisao: { quem: "dono", porque: "viagem" } });
    await tick(deps);
    expect(armazem.todosLogs().filter((e) => e.tipo === "controle")).toHaveLength(1); // não repete o registro
  });
  it("cancelar tudo e cancelar uma tarefa", async () => {
    const { inferir, chamadas } = falsa(() => json({ resultado: "r", justificativa: "j" }));
    const a = mk(TRABALHO, inferir, { controle: { ...LIVRE, cancelar: ["t1"] } });
    a.armazem.salvarTarefas([tarefa({ id: "t1", agente: "maestro" }), tarefa({ id: "t2", agente: "prime" })]);
    await tick(a.deps);
    expect(a.armazem.tarefas().map((t) => t.status)).toEqual(["cancelada", "concluida"]);
    expect(chamadas).toHaveLength(1);
  });
  it("o controle é relido entre os passos: pausar no meio interrompe", async () => {
    const { inferir, chamadas } = falsa(() => json({ resultado: "r", justificativa: "j" }));
    const { armazem, deps } = mk(TRABALHO, inferir);
    let n = 0;
    deps.controle = async () => (++n > 3 ? { ...LIVRE, pausado: true } : LIVRE);
    armazem.salvarTarefas(["a", "b", "c", "d", "e"].map((x, i) => tarefa({ id: x, agente: ["maestro", "prime", "logos", "elo", "rocky"][i] })));
    const r = await tick(deps);
    expect(chamadas.length).toBeLessThan(5);
    expect(r.notas.join()).toMatch(/controle/);
  });
});

describe("rotinas diárias", () => {
  it("sem contexto real, não gasta cota com rotina genérica e registra por quê", async () => {
    const { inferir, chamadas } = falsa(() => "x");
    const { armazem, deps } = mk(TRABALHO, inferir);
    await tick(deps);
    expect(chamadas).toHaveLength(0);
    expect(armazem.todosLogs()[0].decisao.porque).toMatch(/contexto/);
  });
  it("com contexto, cria uma rotina por agente nomeado, uma vez por dia, e dá prioridade ao dono", async () => {
    const { inferir, chamadas } = falsa(() => json({ resultado: "r", justificativa: "j" }));
    const { armazem, deps } = mk(TRABALHO, inferir, { env: { ...ENV, CICLO_CONTEXTO: "O Maximus tem 53 agentes." } });
    armazem.salvarTarefas([tarefa({ id: "dono1", agente: "rocky" })]);
    await tick(deps);
    expect(chamadas[0].messages[1].content).toContain("TAREFA (dono)");
    expect(armazem.tarefas().filter((t) => t.origem === "rotina")).toHaveLength(27);
    await tick(deps);
    expect(armazem.tarefas().filter((t) => t.origem === "rotina")).toHaveLength(27);
  });
});

describe("fase de aprendizado", () => {
  it("agentes com atividade aprendem com o próprio log; a memória guarda a origem; agentes sem atividade não gastam cota", async () => {
    const trab = falsa(() => json({ resultado: "r", justificativa: "j" }));
    const a = mk(TRABALHO, trab.inferir);
    a.armazem.salvarTarefas([tarefa({ id: "t1", agente: "maestro" })]);
    await tick(a.deps);
    const ap = falsa((p) => (/descanso/.test(p.messages[0].content) ? json({ licoes: [{ texto: "Citar a fonte desde o início", tipo: "hipotese" }], justificativa: "padrão visto no log" }) : "?"));
    const b = mk(APRENDER, ap.inferir);
    const r = await tick(b.deps);
    expect(r.fase).toBe("aprendizado");
    expect(ap.chamadas).toHaveLength(1); // só o Maestro tinha atividade
    expect(b.armazem.memoria("maestro")).toMatch(/\[hipotese\] Citar a fonte.*|## 2026-12-12 \(log #\d+, modelo /s);
    expect(b.armazem.memoria("prime")).toBe("");
    const reg = b.armazem.todosLogs().find((e) => e.tipo === "sistema" && e.agente === "honor")!;
    expect(reg).toMatchObject({ resultado: "ok" });
    expect(b.armazem.todosLogs().filter((e) => e.tipo === "sistema" && e.agente === "honor")).toHaveLength(1);
    await tick(b.deps); // segunda execução no mesmo dia: não repete aprendizado nem regressão
    expect(ap.chamadas).toHaveLength(1);
    expect(b.armazem.todosLogs().filter((e) => e.tipo === "sistema" && e.agente === "honor")).toHaveLength(1);
  });
  it("estuda o material atribuído ao agente, em pedaços, e lembra onde parou", async () => {
    fs.mkdirSync(path.join(dir, "material"));
    fs.writeFileSync(path.join(dir, "material", "logos.md"), "agente: logos\n" + "Texto de estudo. ".repeat(400));
    const ap = falsa(() => json({ licoes: [{ texto: "Resumo do trecho", tipo: "fato" }], justificativa: "j" }));
    const { armazem, deps } = mk(APRENDER, ap.inferir);
    await tick(deps);
    expect(ap.chamadas[0].messages[1].content).toContain("MATERIAL DE ESTUDO");
    expect(armazem.estado.leitura["logos.md"]).toBe(3000);
  });
  it("a regressão estrutural detecta corrente adulterada", async () => {
    const trab = falsa(() => json({ resultado: "r", justificativa: "j" }));
    const a = mk(TRABALHO, trab.inferir);
    a.armazem.salvarTarefas([tarefa({ id: "t1", agente: "maestro" })]);
    await tick(a.deps);
    const f = path.join(dir, "logs", fs.readdirSync(path.join(dir, "logs")).find((x) => x.endsWith(".ndjson"))!);
    fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace('"agente":"maestro"', '"agente":"honor"'));
    const b = mk(APRENDER, falsa(() => "").inferir);
    await tick(b.deps);
    const reg = b.armazem.todosLogs().filter((e) => e.tipo === "sistema").pop()!;
    expect(reg.resultado).toBe("erro");
    expect(reg.detalhe).toMatch(/corrente/);
  });
});

describe("inferência real (com fetch simulado)", () => {
  const cad: Modelo[] = [{ p: "openrouter", m: "a/um:free" }, { p: "groq", m: "b/dois" }, { p: "gemini", m: "c-tres" }];
  const resp = (status: number, corpo: object) => new Response(JSON.stringify(corpo), { status });
  it("usa o modelo REAL devolvido pelo provedor e faz fallback explícito em 429", async () => {
    const visto: string[] = [];
    const f = (async (url: string, init: RequestInit) => {
      visto.push(url);
      expect((init.headers as Record<string, string>).Authorization).toMatch(/^Bearer /);
      return visto.length === 1 ? resp(429, {}) : resp(200, { model: "b/dois-20260101", choices: [{ message: { content: "<think>oculto</think>ola" } }], usage: { prompt_tokens: 3, completion_tokens: 2 } });
    }) as unknown as typeof fetch;
    const r = await inferirReal(ENV, 5000, f)({ cadeia: cad, messages: [{ role: "user", content: "oi" }], maxTokens: 50 });
    expect(r).toMatchObject({ ok: true, texto: "ola", modelo: { provedor: "groq", pedido: "b/dois", real: "b/dois-20260101" } });
    expect(r.fallback).toEqual([{ de: "openrouter/a/um:free", para: "groq/b/dois", motivo: "HTTP 429" }]);
    expect(r.tentativas).toHaveLength(2);
    expect(visto[0]).toContain("openrouter.ai");
  });
  it("sem chave: falha, sem chamar a rede nem inventar texto", async () => {
    let chamou = false;
    const f = (async () => ((chamou = true), resp(200, {}))) as unknown as typeof fetch;
    const r = await inferirReal({}, 5000, f)({ cadeia: cad, messages: [], maxTokens: 10 });
    expect(r.ok).toBe(false);
    expect(chamou).toBe(false);
  });
  it("todos falham: ok=false com os motivos", async () => {
    const f = (async () => resp(500, {})) as unknown as typeof fetch;
    const r = await inferirReal(ENV, 5000, f)({ cadeia: cad, messages: [], maxTokens: 10 });
    expect(r.ok).toBe(false);
    expect(r.tentativas.map((t) => t.motivo)).toEqual(["HTTP 500", "HTTP 500", "HTTP 500"]);
  });
  it("com `evitar`, prefere modelo diferente e avisa quando não há outro", async () => {
    const f = (async (_u: string, init: RequestInit) => resp(200, { model: JSON.parse(String(init.body)).model, choices: [{ message: { content: "x" } }] })) as unknown as typeof fetch;
    const a = await inferirReal(ENV, 5000, f)({ cadeia: cad, messages: [], maxTokens: 10, evitar: "a/um" });
    expect(a.modelo!.pedido).toBe("b/dois");
    expect(a.independente).toBe(true);
    const b = await inferirReal(ENV, 5000, f)({ cadeia: [cad[0]], messages: [], maxTokens: 10, evitar: "a/um" });
    expect(b.independente).toBe(false);
  });
});

describe("extrairJson", () => {
  it("acha o objeto no meio de texto e de cercas de código", () => {
    expect(extrairJson('Segue:\n```json\n{"a": "}x", "b": {"c": 1}}\n```')).toEqual({ a: "}x", b: { c: 1 } });
    expect(extrairJson("sem json")).toBeNull();
    expect(extrairJson("[1,2]")).toBeNull();
  });
});

describe("simulação de 24 h, um tick a cada 20 min", () => {
  it("trabalho só fora do descanso, aprendizado só dentro, cotas respeitadas e log íntegro", async () => {
    const { inferir } = falsa((p) => (/descanso/.test(p.messages[0].content) ? json({ licoes: [{ texto: `lição ${Math.random()}`, tipo: "hipotese" }], justificativa: "j" }) : json({ resultado: `r ${Math.random()}`, justificativa: "j", critico: /sentinela|honor/i.test(p.messages[0].content.slice(0, 40)) })));
    const { armazem, deps } = mk(TRABALHO, inferir, { env: { ...ENV, CICLO_CONTEXTO: "contexto do Maximus" }, cfg: { chamadasDia: 120, passosPorTick: 6 } });
    const inicio = new Date("2026-12-12T03:00:00Z").getTime(); // 00:00 em São Paulo
    const porFase = { trabalho: 0, aprendizado: 0 };
    for (let i = 0; i < 72; i++) {
      const t = new Date(inicio + i * 20 * 60_000);
      deps.agora = () => t;
      const r = await tick(deps);
      if (r.chamadas) porFase[r.fase] += r.chamadas;
    }
    const logs = armazem.todosLogs();
    for (const e of logs.filter((x) => ["acao", "revisao", "delegacao"].includes(x.tipo))) expect(e.fase).toBe("trabalho");
    for (const e of logs.filter((x) => x.tipo === "aprendizado")) expect(e.fase).toBe("aprendizado");
    expect(porFase.trabalho).toBeGreaterThan(0);
    expect(armazem.estado.chamadasHoje).toBeLessThanOrEqual(120 + 1);
    expect(armazem.verificar().ok).toBe(true);
    // cada ação registra o modelo real
    expect(logs.filter((x) => x.tipo === "acao").every((x) => x.modelo?.real && x.entrada?.hash && x.saida?.hash)).toBe(true);
  });
});

describe("camadas cognitivas no ciclo", () => {
  it("mesma chave com outro pedido é conflito: não executa e registra o bloqueio", async () => {
    const { inferir, chamadas } = falsa(() => JSON.stringify({ resultado: "ok", justificativa: "j" }));
    const armazem = new Armazem(dir, undefined, true);
    const pedido = "Faça X";
    const { hashTexto } = await import("@/lib/ciclo/log");
    const { resumo } = await import("@/lib/cognicao/falhas");
    armazem.estado.feitos = [`t1:exec:0:0|${resumo(hashTexto("Pedido ANTIGO"))}`];
    armazem.salvarTarefas([tarefa({ id: "t1", agente: "max", pedido })]);
    const r = await tick({ agora: () => TRABALHO, armazem, inferir, controle: async () => LIVRE, env: ENV, tick: "x" });
    expect(chamadas).toHaveLength(0);
    expect(armazem.todosLogs().some((e) => /conflito de idempotência/.test(e.decisao.porque))).toBe(true);
    expect(r.passos).toBe(0);
  });

  it("tarefa concluída vira experiência e a chave passa a guardar o resumo do conteúdo", async () => {
    const { inferir } = falsa(() => JSON.stringify({ resultado: "feito", justificativa: "j" }));
    const armazem = new Armazem(dir, undefined, true);
    armazem.salvarTarefas([tarefa({ id: "t2", agente: "max", pedido: "Resuma o relatório de vendas" })]);
    await tick({ agora: () => TRABALHO, armazem, inferir, controle: async () => LIVRE, env: ENV, tick: "x" });
    expect(armazem.experiencias().map((e) => [e.id, e.resultado])).toEqual([["exp:t2", "sucesso"]]);
    expect(armazem.estado.feitos[0]).toMatch(/^t2:exec:0:0\|[0-9a-f]+:\d+$/);
  });

  it("tarefa em revisão com resultado adulterado volta a ser executada", async () => {
    const { inferir } = falsa(() => JSON.stringify({ resultado: "original", justificativa: "j", critico: true, veredito: "aprovado" }));
    const armazem = new Armazem(dir, undefined, true);
    armazem.salvarTarefas([tarefa({ id: "t3", agente: "max", pedido: "Analise o contrato" })]);
    await tick({ agora: () => TRABALHO, armazem, inferir, controle: async () => LIVRE, env: ENV, tick: "a", });
    const ts = armazem.tarefas();
    const t = ts.find((x) => x.id === "t3")!;
    expect(t.status).toBe("em_revisao");
    t.resultado = "TEXTO ADULTERADO";
    armazem.salvarTarefas(ts);
    await tick({ agora: () => TRABALHO, armazem, inferir: async () => ({ ok: false, motivo: "sem rede", tentativas: [], fallback: [] }) as never, controle: async () => LIVRE, env: ENV, tick: "b" });
    expect(armazem.todosLogs().some((e) => /não bate com o hash/.test(e.decisao.porque))).toBe(true);
  });
});
