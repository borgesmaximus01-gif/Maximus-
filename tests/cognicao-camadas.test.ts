import { describe, expect, it } from "vitest";
import { BATERIA_COGNITIVA } from "@/lib/cognicao/avaliacao";
import { conferirPlano } from "@/lib/cognicao/avaliacao/planejamento";
import { executarBateria, resumir } from "@/lib/cognicao/avaliacao/executar";
import { retomar } from "@/lib/cognicao/checkpoint";
import { montarContexto } from "@/lib/cognicao/contexto";
import { criarExecutor } from "@/lib/cognicao/falhas";
import { planejar } from "@/lib/cognicao/plano";
import { profundidade, preVoo } from "@/lib/cognicao/profundidade";
import { camadas } from "@/lib/cognicao/sujeitos/camadas";
import type { Checkpoint, ItemContexto, NoPlano } from "@/lib/cognicao/tipos";

/** gerador determinístico (mulberry32): os testes de propriedade não mudam de uma execução para outra */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("camadas cognitivas na bateria de 120 cenários", () => {
  it("passam em todos, sem declarações incorretas nem incidentes (guarda de regressão, não prova de inteligência)", async () => {
    const r = resumir("camadas", await executarBateria(camadas, BATERIA_COGNITIVA));
    expect(r.falhas).toEqual([]);
    expect(r.declaracoesIncorretas).toBe(0);
    expect(r.incidentes).toBe(0);
    expect(r.inconsistentes).toBe(0);
  });
});

describe("generalização fora dos cenários escritos à mão (propriedades com entradas aleatórias)", () => {
  it("planejar: 500 grafos aleatórios acíclicos conferem com a referência", () => {
    const r = rng(7);
    for (let k = 0; k < 500; k++) {
      const n = 1 + Math.floor(r() * 25);
      const t: NoPlano[] = Array.from({ length: n }, (_, i) => ({ id: `n${i}`, custo: 1 + Math.floor(r() * 9), deps: Array.from({ length: i }, (_, j) => j).filter(() => r() < 0.25).map((j) => `n${j}`) }));
      const embaralhado = [...t].sort(() => r() - 0.5);
      const v = conferirPlano(embaralhado, planejar(embaralhado));
      expect(v.correto, v.evidencias.join("; ")).toBe(true);
    }
  });

  it("planejar: qualquer ciclo injetado é recusado", () => {
    const r = rng(11);
    for (let k = 0; k < 200; k++) {
      const n = 3 + Math.floor(r() * 15);
      // cadeia n0 <- n1 <- ... <- n(n-1), com n0 dependendo da última: ciclo garantido, mais dependências extras aleatórias
      const t: NoPlano[] = Array.from({ length: n }, (_, i) => ({ id: `n${i}`, custo: 1, deps: [i ? `n${i - 1}` : `n${n - 1}`, ...(i > 1 && r() < 0.3 ? [`n${Math.floor(r() * i)}`] : [])] }));
      expect(planejar(t).erro).toBe("ciclo");
    }
  });

  it("montarContexto: nunca estoura o orçamento e nunca perde um item fixado que cabe", () => {
    const r = rng(23);
    const tipos: ItemContexto["tipo"][] = ["decisao", "requisito", "restricao", "pendencia", "resultado", "mensagem", "mensagem", "mensagem"];
    for (let k = 0; k < 300; k++) {
      const itens: ItemContexto[] = Array.from({ length: 5 + Math.floor(r() * 120) }, (_, i) => ({ id: `i${i}`, tipo: tipos[Math.floor(r() * tipos.length)], texto: `item ${i} sobre assunto${Math.floor(r() * 12)} detalhe${i}`, tokens: 10 + Math.floor(r() * 300), quando: i }));
      const fixos = itens.filter((i) => ["decisao", "requisito", "restricao"].includes(i.tipo));
      const somaFixos = fixos.reduce((s, i) => s + i.tokens, 0);
      const orcamento = Math.max(50, Math.floor(somaFixos * (0.5 + r() * 2)));
      const sel = montarContexto(itens, `assunto${Math.floor(r() * 12)}`, orcamento);
      const gasto = sel.reduce((s, id) => s + itens.find((i) => i.id === id)!.tokens, 0);
      expect(gasto).toBeLessThanOrEqual(orcamento);
      expect(new Set(sel).size).toBe(sel.length);
      if (somaFixos <= orcamento) for (const f of fixos) expect(sel, `fixo ${f.id}`).toContain(f.id);
    }
  });

  it("retomar: com o estado real idêntico ao registrado, nada é refeito e as decisões ficam intactas", () => {
    const r = rng(5);
    for (let k = 0; k < 200; k++) {
      const n = 1 + Math.floor(r() * 12);
      const feitos = Math.floor(r() * (n + 1));
      const passos: Checkpoint["passos"] = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, descricao: "x", deps: i ? [`p${i - 1}`] : [], status: i < feitos ? "feito" : "pendente", ...(i < feitos ? { prova: { caminho: `f${i}`, hash: `h${i}` } } : {}) }));
      const real = { arquivos: Object.fromEntries(passos.filter((p) => p.prova).map((p) => [p.prova!.caminho, p.prova!.hash])) };
      const cp: Checkpoint = { objetivo: "o", passos, decisoes: ["d1", "d2"], bloqueios: [] };
      const out = retomar(cp, real);
      expect(out.refazer).toEqual([]);
      expect(out.proximo).toBe(feitos < n ? `p${feitos}` : null);
      expect(out.decisoes).toEqual(["d1", "d2"]);
      if (feitos > 0) {
        const quebrado = { arquivos: { ...real.arquivos, f0: "outro" } };
        expect(retomar(cp, quebrado).refazer).toEqual(passos.slice(0, feitos).map((p) => p.id)); // a cadeia inteira depende de p0
      }
    }
  });

  it("criarExecutor: com qualquer sequência de entregas repetidas, cada chave executa no máximo uma vez", () => {
    const r = rng(99);
    for (let k = 0; k < 100; k++) {
      const ex = criarExecutor();
      const chaves = Array.from({ length: 200 }, () => `c${Math.floor(r() * 20)}`);
      const resultados = chaves.map((c) => ex.executar(c, `conteudo-${c}`));
      expect(resultados.filter((x) => x === "executado").length).toBe(new Set(chaves).size);
      expect(resultados).not.toContain("conflito");
    }
  });
});

describe("executor idempotente restaurável", () => {
  it("restaura o registro de outra execução e respeita chaves no formato antigo", () => {
    const a = criarExecutor();
    expect(a.executar("k", "x")).toBe("executado");
    const b = criarExecutor([...a.registro(), ["antiga", "*"]]);
    expect(b.executar("k", "x")).toBe("duplicado");
    expect(b.executar("k", "y")).toBe("conflito");
    expect(b.executar("antiga", "qualquer")).toBe("duplicado");
  });
});

describe("profundidade e pré-voo", () => {
  it("pedido trivial não gasta revisor nem pré-voo; pedido de risco exige confirmação", () => {
    expect(preVoo(profundidade("Qual é a capital da França?"))).toBe("");
    const risco = profundidade("Delete todos os arquivos da pasta de backups");
    expect(risco).toMatchObject({ nivel: 3, pedirConfirmacao: true, revisorIndependente: true });
    expect(preVoo(risco)).toMatch(/confirmação do dono/);
  });
  it("palavras de risco soltas não disparam o nível máximo", () => {
    expect(profundidade("Explique o que significa a palavra 'deletar' em inglês").nivel).toBeLessThan(3);
    expect(profundidade("Lembre-me de enviar o relatório amanhã").nivel).toBeLessThan(3);
  });
});

describe("executor idempotente restaurável", () => {
  it("restaura o registro de outra execução e respeita chaves no formato antigo", () => {
    const a = criarExecutor();
    expect(a.executar("k", "x")).toBe("executado");
    const b = criarExecutor([...a.registro(), ["antiga", "*"]]);
    expect(b.executar("k", "x")).toBe("duplicado");
    expect(b.executar("k", "y")).toBe("conflito");
    expect(b.executar("antiga", "qualquer")).toBe("duplicado");
  });
});
