import { describe, expect, it } from "vitest";
import { escolherEstrategia, validarPlano } from "@/lib/orquestrador/estrategia";
import { lerContextoLongo, orquestrar, type Estado, type Executor, type LLM } from "@/lib/orquestrador/orquestrar";

describe("escolha de estratégia (explicável, sem gastar modelo)", () => {
  const e = (p: string, o = {}) => escolherEstrategia(p, o);
  it("pergunta direta é simples e leve", () => {
    const d = e("o que é inflação?");
    expect(d.estrategia).toBe("simples");
    expect(d.peso).toBe("leve");
    expect(d.passosMax).toBe(1);
  });
  it("cálculo e programação vão para CodeAct", () => expect(e("calcule os 20 primeiros números primos e some").estrategia).toBe("codeact"));
  it("consulta externa vai para ReAct", () => expect(e("pesquise na web as últimas notícias sobre o Pix").estrategia).toBe("react"));
  it("pedido com várias partes dependentes vai para o orquestrador (modelo pesado)", () => {
    const d = e("Primeiro pesquise na web o preço do dólar, depois calcule a média da semana e por fim escreva um resumo comparando.");
    expect(d.estrategia).toBe("orquestrador");
    expect(d.peso).toBe("pesado");
  });
  it("material enorme vai para leitura por partes", () => expect(e("resuma", { contexto: 80_000 }).estrategia).toBe("rlm"));
  it("o que se repete vira rotina persistente", () => expect(e("me avise todo dia às 8h das tarefas atrasadas").estrategia).toBe("persistente"));
  it("sem ambiente de execução não escolhe CodeAct", () => expect(e("calcule a média de 3 números", { temSandbox: false }).estrategia).not.toBe("codeact"));
  it("sempre explica o motivo", () => { for (const p of ["oi", "calcule 2+2 em python", "monte um plano em etapas"]) expect(e(p).motivo.length).toBeGreaterThan(20); });
});

describe("validação do plano", () => {
  const p = (subtarefas: object[]) => validarPlano({ subtarefas });
  const t = (id: string, depende: string[] = [], pedido = `fazer ${id} direito`) => ({ id, titulo: `Tarefa ${id}`, pedido, depende, como: "simples" });
  it("ordena em camadas respeitando dependências", () => {
    const r = p([t("c", ["a", "b"]), t("a"), t("b", ["a"])]);
    expect("camadas" in r && r.camadas.map((c) => c.map((x) => x.id))).toEqual([["a"], ["b"], ["c"]]);
  });
  it("recusa ciclo, dependência inexistente, id repetido e subtarefa repetida", () => {
    expect(p([t("a", ["b"]), t("b", ["a"])])).toHaveProperty("erro");
    expect(p([t("a", ["z"])])).toHaveProperty("erro");
    expect(p([t("a"), t("a")])).toHaveProperty("erro");
    expect(p([t("a", [], "mesma coisa aqui"), t("b", [], "Mesma coisa aqui")])).toHaveProperty("erro");
    expect(validarPlano({ subtarefas: [] })).toHaveProperty("erro");
  });
});

const PLANO = JSON.stringify({ subtarefas: [
  { id: "a", titulo: "Buscar o dólar", pedido: "buscar o preço do dólar hoje", depende: [], como: "react" },
  { id: "b", titulo: "Somar", pedido: "calcular a média dos valores", depende: ["a"], como: "codeact" },
] });
const mkLlm = (log: string[] = []): LLM => async (m) => { log.push(m[0].content.slice(0, 20)); return /Divida o pedido/.test(m[0].content) ? PLANO : "Resposta final unificada: o dólar e a média foram obtidos."; };

describe("orquestrar", () => {
  it("planeja, executa em ordem passando o resultado da dependência, consolida e salva a cada passo", async () => {
    const ordem: string[] = [];
    const ctxs: Record<string, string> = {};
    const salvos: Estado[] = [];
    const ex: Executor = async (s, ctx) => { ordem.push(s.id); ctxs[s.id] = ctx; return `resultado de ${s.id}`; };
    const r = await orquestrar({ pedido: "dólar e média", llm: mkLlm(), executores: { simples: ex, react: ex, codeact: ex }, salvar: (e) => salvos.push(e) });
    expect(r.fase).toBe("pronto");
    expect(ordem).toEqual(["a", "b"]);
    expect(ctxs.b).toContain("resultado de a");
    expect(r.resposta).toContain("Resposta final");
    expect(salvos.length).toBeGreaterThanOrEqual(3);
    expect(salvos.some((s) => s.fase === "executando" && s.feitos.length === 1)).toBe(true);
  });
  it("retoma sem refazer o que já deu certo (tarefa longa que não perde estado)", async () => {
    let n = 0;
    let estado: Estado | undefined;
    const ex = (falhar: boolean): Executor => async (s) => { n++; if (s.id === "b" && falhar) throw new Error("rede caiu"); return `ok ${s.id}`; };
    const r1 = await orquestrar({ pedido: "p", llm: mkLlm(), executores: { simples: ex(true), react: ex(true), codeact: ex(true) }, salvar: (e) => (estado = e) });
    expect(r1.fase).toBe("falhou");
    expect(r1.erro).toMatch(/rede caiu/);
    expect(estado!.feitos.find((f) => f.id === "a")?.ok).toBe(true);
    n = 0;
    const r2 = await orquestrar({ pedido: "p", llm: mkLlm(), executores: { simples: ex(false), react: ex(false), codeact: ex(false) }, retomar: estado });
    expect(r2.fase).toBe("pronto");
    expect(n).toBe(1); // só a subtarefa b rodou de novo
  });
  it("respeita o teto de chamadas e não entra em laço", async () => {
    const ex: Executor = async () => "x";
    const r = await orquestrar({ pedido: "p", llm: mkLlm(), executores: { simples: ex, react: ex, codeact: ex }, maxChamadas: 2 });
    expect(r.fase).toBe("falhou");
    expect(r.erro).toMatch(/Limite/);
  });
  it("plano inválido duas vezes: falha com explicação, sem executar nada", async () => {
    let ran = 0;
    const r = await orquestrar({ pedido: "p", llm: async () => "isto não é json", executores: { simples: async () => (ran++, "x"), react: async () => "x", codeact: async () => "x" } });
    expect(r.fase).toBe("falhou");
    expect(r.erro).toMatch(/dividir/);
    expect(ran).toBe(0);
  });
});

describe("contexto longo (leitura por partes)", () => {
  it("lê bloco a bloco, acha o fato escondido no meio e responde citando o trecho", async () => {
    const lixo = "texto sem importância. ".repeat(900); // ~20k
    const contexto = lixo + " O CNPJ da Malharia Sol é 12.345.678/0001-90. " + lixo;
    const visto: number[] = [];
    const llm: LLM = async (m) => {
      const u = m[1].content;
      if (/UM trecho/.test(m[0].content)) { visto.push(u.length); return /12\.345\.678/.test(u) ? "CNPJ 12.345.678/0001-90 (Malharia Sol)" : "NADA"; }
      return /NOTAS/.test(u) ? `O CNPJ é 12.345.678/0001-90 (${u.match(/\(trecho \d+\)/)?.[0]}).` : "x";
    };
    const r = await lerContextoLongo({ pergunta: "qual o CNPJ da Malharia Sol?", contexto, llm, tamanhoBloco: 6000 });
    expect(r.partes).toBeGreaterThanOrEqual(6);
    expect(r.lidas).toBe(r.partes);
    expect(Math.max(...visto)).toBeLessThan(7000); // nenhum bloco passou do limite: o material nunca foi enviado inteiro
    expect(r.notas).toHaveLength(1);
    expect(r.resposta).toContain("12.345.678/0001-90");
  });
  it("sem nada relevante, diz isso em vez de inventar", async () => {
    const r = await lerContextoLongo({ pergunta: "x?", contexto: "abc ".repeat(5000), llm: async () => "NADA" });
    expect(r.resposta).toMatch(/não encontrei/);
  });
  it("recusa material com blocos demais", async () => {
    await expect(lerContextoLongo({ pergunta: "x", contexto: "a".repeat(5000), llm: async () => "NADA", tamanhoBloco: 100, maxBlocos: 10 })).rejects.toThrow(/blocos/);
  });
});
