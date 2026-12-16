import { afterEach, describe, expect, it } from "vitest";
import { z } from "@/lib/zod";
import { analisar } from "@/lib/nucleo/intencao";
import { criarRun, executar, pendencias, retomar, type DepsExecutor } from "@/lib/nucleo/executor";
import { ErroFerramenta, criarRegistro, type Ferramenta } from "@/lib/nucleo/ferramentas";
import { LlmRoteado, SEM_LLM } from "@/lib/nucleo/llm";
import { Memoria } from "@/lib/nucleo/memoria";
import { trabalhar } from "@/lib/nucleo/motor";
import { bibliotecaPadrao } from "@/lib/nucleo/bibliotecaImperio";
import { Traces } from "@/lib/nucleo/traces";
import { RunSchema, TarefaSchema, type Run } from "@/lib/nucleo/tipos";
import { provedorFalso, type Chamada, type Servidor } from "./helpers/servidores";

const abertos: Servidor[] = [];
afterEach(async () => {
  while (abertos.length) await abertos.pop()!.fechar();
});

const ehPlanejador = (c: Chamada) => /planejador do MAXIMUS/.test(c.mensagens[0]?.content ?? "");
const ehVerificador = (c: Chamada) => /verific|confer/i.test(c.mensagens[0]?.content ?? "") && /JSON/.test(c.mensagens[0]?.content ?? "") && !ehPlanejador(c);

async function mundo(responder: Parameters<typeof provedorFalso>[0], chaves: Record<string, string> = { groq: "kg", openrouter: "ko" }) {
  const { srv, chamadas } = provedorFalso(responder);
  const s = await srv;
  abertos.push(s);
  const traces = new Traces();
  const llm = new LlmRoteado({ chaves, bases: { groq: s.url, openrouter: s.url, nvidia: s.url }, traces });
  return { llm, traces, chamadas, s };
}

const T = (t: Record<string, unknown>) => TarefaSchema.parse({ status: "pendente", tentativas: 0, depende: [], ...t });
const deps = (d: Partial<DepsExecutor> & Pick<DepsExecutor, "llm">): DepsExecutor => ({ registro: criarRegistro(), memoria: new Memoria(), biblioteca: bibliotecaPadrao(), traces: new Traces(), autonomia: "sugerir", dormir: async () => {}, ...d });
const ferramenta = (nome: string, fn: Ferramenta["executar"], risco: Ferramenta["risco"] = "leitura"): Ferramenta => ({ nome, descricao: nome, risco, args: z.object({}).strict(), executar: fn });
const run = (tarefas: ReturnType<typeof T>[], pedido = "Faça o trabalho completo e detalhado") => criarRun(pedido, analisar(pedido), tarefas, "local");

describe("modelo falho → reserva (rede HTTP real)", () => {
  it("429 no principal: a reserva responde, a saúde e os traces registram", async () => {
    const m = await mundo((c) => (c.chave === "kg" ? { status: 429 } : { texto: "Resposta da reserva com conteúdo útil." }));
    const r = await m.llm.chamar({ papel: "executar", mensagens: [{ role: "user", content: "oi" }], complexidade: 0.6 });
    expect(r.modelo).toMatch(/^openrouter\|/);
    expect(r.tentativas).toBeGreaterThanOrEqual(2);
    expect(m.chamadas[0].chave).toBe("kg");
    expect(m.chamadas.at(-1)!.chave).toBe("ko");
    const falha = m.traces.itens.find((t) => !t.ok);
    expect(falha).toMatchObject({ tipo: "modelo", status: 429 });
    // o modelo que bateu no limite sai de cena por um tempo: a próxima chamada nem tenta
    const antes = m.chamadas.length;
    await m.llm.chamar({ papel: "executar", mensagens: [{ role: "user", content: "de novo" }], complexidade: 0.6 });
    expect(m.chamadas.slice(antes).every((c) => c.chave === "ko")).toBe(true);
  });
  it("sem nenhum provedor disponível lança erro claro", async () => {
    const m = await mundo(() => ({ status: 500 }));
    await expect(m.llm.chamar({ papel: "executar", mensagens: [{ role: "user", content: "x" }], complexidade: 0.5 })).rejects.toThrow();
  });
});

describe("planejamento pelo modelo", () => {
  const PEDIDO = "Compare duas estratégias de estudo, monte um plano passo a passo para três meses e depois resuma o resultado em tópicos.";
  const plano = JSON.stringify({ tarefas: [
    { id: "a1", titulo: "Levantar estratégias", tipo: "agente", agente: "maestro" },
    { id: "a2", titulo: "Montar cronograma", tipo: "agente", agente: "maestro" },
    { id: "sintese", titulo: "Consolidar", tipo: "sintese", depende: ["a1", "a2"] },
  ] });

  it("usa o plano JSON do modelo e executa as tarefas dele", async () => {
    const m = await mundo((c) => (ehPlanejador(c) ? { texto: "```json\n" + plano + "\n```" } : { texto: "Conteúdo produzido pelo modelo para esta etapa do trabalho." }));
    const r = await trabalhar(PEDIDO, { llm: m.llm, dormir: async () => {} });
    expect(r.run.plano).toBe("ia");
    expect(r.run.tarefas.map((t) => t.id)).toEqual(["a1", "a2", "sintese"]);
    expect(r.estado).toBe("concluido");
    expect(r.texto.length).toBeGreaterThan(20);
  });
  it("plano inválido é devolvido ao modelo uma vez para corrigir", async () => {
    let plan = 0;
    const m = await mundo((c) => {
      if (!ehPlanejador(c)) return { texto: "Conteúdo produzido para a etapa." };
      return { texto: ++plan === 1 ? JSON.stringify({ tarefas: [{ id: "x", titulo: "t", tipo: "ferramenta", ferramenta: "inexistente.coisa" }] }) : plano };
    });
    const r = await trabalhar(PEDIDO, { llm: m.llm, dormir: async () => {} });
    expect(plan).toBe(2);
    expect(r.run.plano).toBe("ia");
    expect(r.notas.join(" ")).toMatch(/recusado/);
    const correcao = m.chamadas.filter(ehPlanejador).at(-1)!.mensagens.at(-1)!.content;
    expect(correcao).toMatch(/não existe/);
  });
  it("lixo duas vezes: cai no plano local e o trabalho sai mesmo assim", async () => {
    const m = await mundo((c) => (ehPlanejador(c) ? { texto: "não sei fazer JSON" } : { texto: "Conteúdo produzido para a etapa." }));
    const r = await trabalhar(PEDIDO, { llm: m.llm, dormir: async () => {} });
    expect(r.run.plano).toBe("local");
    expect(["concluido", "parcial"]).toContain(r.estado);
    expect(r.texto.length).toBeGreaterThan(20);
  });
});

describe("execução: paralelismo, retentativa, falha e dependências", () => {
  it("tarefas independentes rodam juntas (3 × 200 ms em bem menos de 600 ms)", async () => {
    const lenta = ferramenta("teste.lenta", async () => {
      await new Promise((ok) => setTimeout(ok, 200));
      return { texto: "ok" };
    });
    const reg = criarRegistro([lenta]);
    const r = run([T({ id: "f1", titulo: "1", tipo: "ferramenta", ferramenta: "teste.lenta", args: {} }), T({ id: "f2", titulo: "2", tipo: "ferramenta", ferramenta: "teste.lenta", args: {} }), T({ id: "f3", titulo: "3", tipo: "ferramenta", ferramenta: "teste.lenta", args: {} })]);
    const ini = Date.now();
    const fim = await executar(r, deps({ registro: reg, llm: SEM_LLM }));
    const ms = Date.now() - ini;
    expect(fim.tarefas.every((t) => t.status === "concluida")).toBe(true);
    expect(ms).toBeLessThan(500);
    const seq = await executar(r, deps({ registro: reg, llm: SEM_LLM, paralelismo: 1 }));
    expect(seq.estado).toBe("concluido");
  });
  it("ferramenta instável: tenta de novo com espera crescente e acaba funcionando", async () => {
    let n = 0;
    const esperas: number[] = [];
    const flaky = ferramenta("teste.flaky", async () => {
      if (++n < 3) throw new ErroFerramenta("rede caiu", true);
      return { texto: "veio na terceira" };
    });
    const fim = await executar(run([T({ id: "f1", titulo: "f", tipo: "ferramenta", ferramenta: "teste.flaky", args: {} })]), deps({ registro: criarRegistro([flaky]), llm: SEM_LLM, dormir: async (ms) => void esperas.push(ms) }));
    expect(n).toBe(3);
    expect(fim.tarefas[0]).toMatchObject({ status: "concluida", resultado: "veio na terceira", tentativas: 3 });
    expect(esperas).toHaveLength(2);
    expect(esperas[1]).toBeGreaterThan(esperas[0] * 0.9);
  });
  it("erro sem sentido em repetir (argumento/recusa) não gasta tentativas", async () => {
    let n = 0;
    const duro = ferramenta("teste.duro", async () => {
      n++;
      throw new ErroFerramenta("recusado por segurança", false);
    });
    const fim = await executar(run([T({ id: "f1", titulo: "f", tipo: "ferramenta", ferramenta: "teste.duro", args: {} })]), deps({ registro: criarRegistro([duro]), llm: SEM_LLM }));
    expect(n).toBe(1);
    expect(fim.tarefas[0].status).toBe("falhou");
  });
  it("falha propaga: dependente é ignorada, a síntese diz o que faltou e o trabalho fica parcial", async () => {
    const quebra = ferramenta("teste.quebra", async () => {
      throw new ErroFerramenta("fora do ar", false);
    });
    const boa = ferramenta("teste.boa", async () => ({ texto: "dado bom" }));
    const fim = await executar(run([
      T({ id: "f1", titulo: "quebra", tipo: "ferramenta", ferramenta: "teste.quebra", args: {} }),
      T({ id: "f2", titulo: "boa", tipo: "ferramenta", ferramenta: "teste.boa", args: {} }),
      T({ id: "f3", titulo: "depende da quebra", tipo: "ferramenta", ferramenta: "teste.boa", args: {}, depende: ["f1"] }),
      T({ id: "sintese", titulo: "Consolidar", tipo: "sintese", depende: ["f1", "f2", "f3"], tolerante: true }),
    ]), deps({ registro: criarRegistro([quebra, boa]), llm: SEM_LLM }));
    const st = Object.fromEntries(fim.tarefas.map((t) => [t.id, t.status]));
    expect(st).toMatchObject({ f1: "falhou", f2: "concluida", f3: "ignorada", sintese: "concluida" });
    expect(fim.estado).toBe("parcial");
    expect(fim.resultado).toMatch(/dado bom/);
    expect(fim.resultado).toMatch(/fora do ar|não consegui|faltou/i);
  });
});

describe("aprovação, checkpoint e retomada", () => {
  const apaga = (feito: string[]) => ferramenta("teste.apaga", async () => (feito.push("apagou"), { texto: "apagado" }), "sensivel");
  it("ação sensível PARA e só executa depois da aprovação explícita; o que já estava feito não se repete", async () => {
    const feito: string[] = [];
    let leituras = 0;
    const le = ferramenta("teste.le", async () => (leituras++, { texto: "lido" }));
    const reg = criarRegistro([apaga(feito), le]);
    const r0 = run([
      T({ id: "f1", titulo: "ler", tipo: "ferramenta", ferramenta: "teste.le", args: {} }),
      T({ id: "f2", titulo: "apagar", tipo: "ferramenta", ferramenta: "teste.apaga", args: {}, depende: ["f1"] }),
      T({ id: "sintese", titulo: "Consolidar", tipo: "sintese", depende: ["f1", "f2"], tolerante: true }),
    ]);
    const pontos: Run[] = [];
    const parado = await executar(r0, deps({ registro: reg, llm: SEM_LLM, autonomia: "agir", aoCheckpoint: (x) => void pontos.push(x) }));
    expect(feito).toEqual([]);
    expect(parado.estado).toBe("aguardando_aprovacao");
    const pend = pendencias(parado);
    expect(pend).toHaveLength(1);
    expect(pend[0]).toMatchObject({ tarefa: "f2", ferramenta: "teste.apaga" });
    expect(pontos.length).toBeGreaterThan(0);
    // o checkpoint sobrevive a ir e voltar como JSON (é assim que o navegador o guarda)
    const guardado = RunSchema.parse(JSON.parse(JSON.stringify(parado)));
    // sem aprovação, retomar não libera nada
    const denovo = await executar(retomar(guardado), deps({ registro: reg, llm: SEM_LLM, autonomia: "agir" }));
    expect(feito).toEqual([]);
    expect(denovo.estado).toBe("aguardando_aprovacao");
    // aprovação de uma tarefa que não existe não libera a outra
    const errada = await executar(retomar(guardado, { aprovar: ["qualquer"] }), deps({ registro: reg, llm: SEM_LLM, autonomia: "agir" }));
    expect(feito).toEqual([]);
    expect(errada.estado).toBe("aguardando_aprovacao");
    const ok = await executar(retomar(guardado, { aprovar: ["f2"] }), deps({ registro: reg, llm: SEM_LLM, autonomia: "agir" }));
    expect(feito).toEqual(["apagou"]);
    expect(ok.estado).toBe("concluido");
    expect(leituras).toBe(1 + 0 + 0); // a leitura (f1) já estava concluída: não rodou de novo
  });
  it("interrupção no meio: a retomada continua do ponto e não refaz as tarefas concluídas", async () => {
    const chamadas: string[] = [];
    const ctrl = new AbortController();
    const a = ferramenta("teste.a", async () => (chamadas.push("a"), { texto: "A" }));
    const b = ferramenta("teste.b", async () => (chamadas.push("b"), { texto: "B" }));
    const reg = criarRegistro([a, b]);
    const r0 = run([
      T({ id: "f1", titulo: "a", tipo: "ferramenta", ferramenta: "teste.a", args: {} }),
      T({ id: "f2", titulo: "b", tipo: "ferramenta", ferramenta: "teste.b", args: {}, depende: ["f1"] }),
    ]);
    let ultimo: Run | undefined;
    const meio = await executar(r0, deps({ registro: reg, llm: SEM_LLM, signal: ctrl.signal, aoCheckpoint: (x) => { ultimo = x; if (x.tarefas[0].status === "concluida") ctrl.abort(); } }));
    expect(chamadas).toEqual(["a"]);
    expect(meio.estado).toBe("executando");
    const volta = await executar(retomar(RunSchema.parse(JSON.parse(JSON.stringify(ultimo)))), deps({ registro: reg, llm: SEM_LLM }));
    expect(chamadas).toEqual(["a", "b"]);
    expect(volta.estado).toBe("concluido");
  });
  it("autonomia 'sugerir' pede aprovação até para escrever na memória; 'agir' libera só a escrita reversível", async () => {
    const mem = new Memoria();
    const tarefa = () => run([T({ id: "f1", titulo: "salvar", tipo: "ferramenta", ferramenta: "memoria.salvar", args: { texto: "Gosto de respostas curtas", tipo: "preferencia" } })]);
    const sug = await executar(tarefa(), deps({ llm: SEM_LLM, memoria: mem, autonomia: "sugerir" }));
    expect(sug.estado).toBe("aguardando_aprovacao");
    expect(mem.itens.filter((i) => i.tipo === "preferencia")).toHaveLength(0);
    const agir = await executar(tarefa(), deps({ llm: SEM_LLM, memoria: mem, autonomia: "agir" }));
    expect(agir.estado).toBe("concluido");
    expect(mem.itens.some((i) => i.texto.includes("respostas curtas"))).toBe(true);
  });
});

describe("verificação e trabalho ponta a ponta", () => {
  it("citação [n] que não corresponde a nenhuma fonte real é removida do texto entregue", async () => {
    let n = 0;
    const m = await mundo((c) => (ehVerificador(c) ? { texto: '{"ok":true,"notas":[]}' } : { texto: ++n === 1 ? "Segundo a obra, o estoicismo prega calma [7]." : "O estoicismo prega calma diante do que não controlamos." }));
    const pedido = "Explique o que é estoicismo";
    const r = run([T({ id: "a1", titulo: "Responder", tipo: "agente", agente: "maestro", verificar: true })], pedido);
    const fim = await executar(r, deps({ llm: m.llm }));
    const t = fim.tarefas[0];
    expect(t.status).toBe("concluida");
    expect(t.resultado).not.toMatch(/\[7\]/);
    expect(t.resultado).toMatch(/estoicismo prega calma/);
    expect(n).toBeGreaterThanOrEqual(1);
  });
  it("sem nenhum modelo o núcleo ainda entrega (motor local), grava memória episódica e traces", async () => {
    const memoria = new Memoria();
    const traces = new Traces();
    const r = await trabalhar("Quanto é 12 * 7 + 3?", { llm: SEM_LLM, memoria, traces, dormir: async () => {} });
    expect(["concluido", "parcial"]).toContain(r.estado);
    expect(r.texto).toMatch(/87/);
    expect(memoria.itens.some((i) => i.tipo === "episodica")).toBe(true);
    expect(traces.itens.some((t) => t.tipo === "decisao" && t.alvo === "plano")).toBe(true);
    expect(r.tracesNovos.length).toBeGreaterThan(0);
  });
  it("preferência dita no pedido vira memória e entra no próximo trabalho", async () => {
    const memoria = new Memoria();
    const r = await trabalhar("Lembre que eu prefiro respostas curtas. Quanto é 2+2?", { llm: SEM_LLM, memoria, dormir: async () => {} });
    expect(r.aprendido.some((a) => a.item.tipo === "preferencia")).toBe(true);
    expect(memoria.itens.some((i) => i.tipo === "preferencia")).toBe(true);
  });
  it("trabalho com modelo real (HTTP) usa o cálculo exato da ferramenta e termina verificado", async () => {
    const m = await mundo((c) => (ehPlanejador(c) ? { texto: "x" } : { texto: "O resultado da conta é 87, conforme a calculadora." }));
    const r = await trabalhar("Quanto é 12 * 7 + 3?", { llm: m.llm, dormir: async () => {} });
    expect(r.texto).toMatch(/87/);
    expect(["concluido", "parcial"]).toContain(r.estado);
  });
});
