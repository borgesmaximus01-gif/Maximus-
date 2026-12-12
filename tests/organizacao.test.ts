import { describe, expect, it } from "vitest";
import { TODOS_OS_CONTRATOS, contratoDe, revisorDe } from "@/lib/organizacao/contrato";
import { estadoDoAgente, indicadores, mudarFase, podeDelegar, aoMudarFilho, faseDe } from "@/lib/organizacao/fila";
import { lerVeredito, verificacaoEstrutural } from "@/lib/organizacao/revisao";
import { executarOrdem, type Executor } from "@/lib/organizacao/execucao";
import { novaOrdem, substituirOrdem } from "@/lib/ordens";
import { emptyState } from "@/lib/store";
import { buildSystemPrompt } from "@/lib/modes";
import type { Ordem } from "@/lib/ordemTipos";

const longo = "Entrega completa com resultado, próximos passos e dependências, pronta para uso imediato.";

describe("contrato dos 53", () => {
  it("existe contrato para os 53, com revisor e ferramentas", () => {
    expect(TODOS_OS_CONTRATOS).toHaveLength(53);
    for (const c of TODOS_OS_CONTRATOS) {
      expect(c.cargo.length).toBeGreaterThan(3);
      expect(c.ferramentas.length).toBeGreaterThan(0);
      expect(c.competencias.length).toBeGreaterThan(0);
    }
  });
  it("revisores: Honor audita os demais, Sentinela audita Honor, superior revisa auxiliar", () => {
    expect(revisorDe("maestro")).toBe("honor");
    expect(revisorDe("honor")).toBe("sentinela");
    expect(revisorDe("aux01")).toBe("apogeu");
    expect(contratoDe("honor")!.podeReprovar).toBe(true);
    expect(contratoDe("aux01")!.delegaPara).toEqual([]);
  });
});

describe("delegação", () => {
  it("regras de escopo, ciclo e profundidade", () => {
    expect(podeDelegar("dono", "rocky", undefined, []).ok).toBe(true);
    expect(podeDelegar("rocky", "maestro", undefined, []).ok).toBe(false);
    expect(podeDelegar("apogeu", "aux01", undefined, []).ok).toBe(true);
    expect(podeDelegar("apogeu", "aux06", undefined, []).ok).toBe(false);
    const raiz: Ordem = { ...novaOrdem("magno", "x"), id: "r" };
    const filho: Ordem = { ...novaOrdem("apogeu", "y"), id: "f", pai: "r" };
    expect(podeDelegar("apogeu", "magno", filho, [raiz, filho]).ok).toBe(false); // ciclo
    const neto: Ordem = { ...novaOrdem("aux01", "z"), id: "n", pai: "f" };
    expect(podeDelegar("magno", "colosso", neto, [raiz, filho, neto]).ok).toBe(false); // profundidade
  });
  it("mãe volta a executar quando os filhos concluem e bloqueia se um bloquear", () => {
    const mae = { ...novaOrdem("magno", "x"), id: "m", fase: "aguardando" as const };
    const f1 = { ...novaOrdem("apogeu", "a"), id: "a", pai: "m", fase: "concluida" as const };
    const f2 = { ...novaOrdem("royal", "b"), id: "b", pai: "m", fase: "executando" as const };
    expect(faseDe(aoMudarFilho(mae, [f1, f2], 1))).toBe("aguardando");
    expect(faseDe(aoMudarFilho(mae, [f1, { ...f2, fase: "concluida" }], 1))).toBe("executando");
    expect(faseDe(aoMudarFilho(mae, [f1, { ...f2, fase: "bloqueada" }], 1))).toBe("bloqueada");
  });
});

describe("máquina de estados", () => {
  it("recusa saltos e deriva o estado do agente", () => {
    const o = novaOrdem("maestro", "faça");
    expect(mudarFase({ ...o, fase: "concluida" }, "executando", 1).ok).toBe(false);
    expect(estadoDoAgente("maestro", [])).toBe("disponivel");
    expect(estadoDoAgente("maestro", [{ ...o, fase: "revisando" }])).toBe("revisando");
    expect(estadoDoAgente("maestro", [{ ...o, fase: "bloqueada", status: "falhou" }])).toBe("bloqueado");
    expect(estadoDoAgente("maestro", [{ ...o, fase: "concluida", status: "entregue" }])).toBe("concluido");
  });
});

describe("revisão", () => {
  it("leitura estrita do veredito", () => {
    expect(lerVeredito("VEREDITO: REPROVADO\nMOTIVO: números inventados").veredito).toBe("reprovado");
    expect(lerVeredito("VEREDITO: COM RESSALVAS\nMOTIVO: ok").veredito).toBe("ressalvas");
    expect(lerVeredito("Acho que está aprovado.").veredito).toBe("indefinido");
    expect(lerVeredito("Texto\nVEREDITO: APROVADO").veredito).toBe("indefinido");
  });
  it("verificação estrutural", () => {
    expect(verificacaoEstrutural("pedido qualquer longo o bastante", "").ok).toBe(false);
    expect(verificacaoEstrutural("pedido", longo + " TODO").ok).toBe(false);
    expect(verificacaoEstrutural("pedido", longo).ok).toBe(true);
  });
});

describe("executarOrdem", () => {
  const rodar = async (cumprir: Executor, base = novaOrdem("maestro", "Implemente a migração do módulo de cobrança e depois valide")) => {
    const fases: string[] = [];
    let t = 1000;
    const r = await executarOrdem(base, { cumprir, salvar: (o) => fases.push(faseDe(o)), agora: () => (t += 10) });
    return { r, fases };
  };
  it("sem modelo: conclui e registra revisão indisponível, sem fingir parecer", async () => {
    const { r, fases } = await rodar(async () => ({ entrega: longo, fonte: "local" }));
    expect(faseDe(r)).toBe("concluida");
    expect(r.revisao?.veredito).toBe("indisponivel");
    expect(fases).toEqual(["executando", "revisando", "concluida"]);
  });
  it("Honor reprova, autor refaz, Honor aprova", async () => {
    let n = 0;
    const { r } = await rodar(async (ag) => (ag === "honor" ? { entrega: ++n === 1 ? "VEREDITO: REPROVADO\nMOTIVO: falta teste" : "VEREDITO: APROVADO\nMOTIVO: ok", fonte: "ia" } : { entrega: longo, fonte: "ia" }));
    expect(faseDe(r)).toBe("concluida");
    expect(r.retrabalhos).toBe(1);
    expect(r.revisao?.veredito).toBe("aprovado");
  });
  it("segunda reprovação bloqueia", async () => {
    const { r } = await rodar(async (ag) => (ag === "honor" ? { entrega: "VEREDITO: REPROVADO\nMOTIVO: errado", fonte: "ia" } : { entrega: longo, fonte: "ia" }));
    expect(faseDe(r)).toBe("bloqueada");
    expect(r.status).toBe("falhou");
    expect(r.motivoBloqueio).toContain("Honor");
    expect(indicadores("maestro", [r]).reprovacoes).toBe(2);
  });
  it("erro do executor bloqueia; pedido simples não passa por revisão", async () => {
    expect(faseDe((await rodar(async () => { throw new Error("rede"); })).r)).toBe("bloqueada");
    const { r } = await rodar(async () => ({ entrega: longo, fonte: "local" }), novaOrdem("rocky", "Monte um treino"));
    expect(r.revisao).toBeUndefined();
    expect(faseDe(r)).toBe("concluida");
  });
  it("a ordem persiste no estado e sobrevive ao esquema", async () => {
    const { r } = await rodar(async () => ({ entrega: longo, fonte: "local" }));
    const s = substituirOrdem(emptyState(), r);
    expect(s.operacao?.ordens?.[0].historico?.length).toBeGreaterThan(1);
  });
});

describe("persona", () => {
  it("só o Max recebe a persona; sem imitar ator", () => {
    expect(buildSystemPrompt("jarvis", undefined, undefined, { agente: "max" })).toContain("Conduta do Max");
    expect(buildSystemPrompt("jarvis", undefined, undefined, { agente: "maestro" })).not.toContain("Conduta do Max");
  });
});

import { executarEquipe } from "@/lib/organizacao/execucao";
describe("executarEquipe", () => {
  const montar = (cumprir: Executor) => {
    const todas: Ordem[] = [];
    const pai: Ordem = { ...novaOrdem("magno", "Consolide a análise de nicho"), id: "pai" };
    todas.push(pai);
    const salvar = (o: Ordem) => { const i = todas.findIndex((x) => x.id === o.id); i >= 0 ? (todas[i] = o) : todas.push(o); };
    return { todas, pai, deps: { cumprir, salvar, agora: () => 5000 }, criar: salvar };
  };
  it("filhos executam, mãe aguarda e depois consolida com os resultados como dado", async () => {
    const vistos: string[] = [];
    const { todas, pai, deps, criar } = montar(async (ag, p) => { vistos.push(`${ag}:${p.includes("Resultados das delegações") ? "ctx" : "-"}`); return { entrega: longo + ag, fonte: "local" }; });
    const r = await executarEquipe(pai, [{ agente: "apogeu", pedido: "Posicione a oferta" }, { agente: "colosso", pedido: "Esboce o produto" }], () => todas, criar, deps);
    expect(faseDe(r)).toBe("concluida");
    expect(vistos).toEqual(["apogeu:-", "colosso:-", "magno:ctx"]);
    expect(todas.filter((o) => o.pai === "pai")).toHaveLength(2);
  });
  it("delegação fora do escopo bloqueia a mãe sem executar nada", async () => {
    let chamou = false;
    const { todas, pai, deps, criar } = montar(async () => { chamou = true; return { entrega: longo, fonte: "local" }; });
    const r = await executarEquipe(pai, [{ agente: "rocky", pedido: "Monte treino" }], () => todas, criar, deps);
    expect(faseDe(r)).toBe("bloqueada");
    expect(chamou).toBe(false);
  });
  it("filho bloqueado bloqueia a mãe", async () => {
    const { todas, pai, deps, criar } = montar(async (ag) => { if (ag === "apogeu") throw new Error("rede"); return { entrega: longo, fonte: "local" }; });
    const r = await executarEquipe(pai, [{ agente: "apogeu", pedido: "Posicione a oferta" }], () => todas, criar, deps);
    expect(faseDe(r)).toBe("bloqueada");
    expect(r.motivoBloqueio).toContain("Apogeu");
  });
});

import { aguardar, retomar, rotuloDaOrdem } from "@/lib/organizacao/fila";
import { ErroProvedor } from "@/lib/cerebroia";

describe("espera por recursos e por autorização (§9)", () => {
  const base = () => ({ ...novaOrdem("maestro", "escreva um teste simples"), fase: "executando" as const });
  it("aguardar registra o motivo e o rótulo; retomar limpa", () => {
    const r = aguardar(base(), "recursos", "cota", 5);
    expect(r.ok && rotuloDaOrdem(r.ordem)).toBe("aguardando recursos");
    const v = r.ok ? retomar(r.ordem, 6) : r;
    expect(v.ok && v.ordem.espera).toBeUndefined();
    expect(v.ok && rotuloDaOrdem(v.ordem)).toBe("em execução");
  });
  it("espera por autorização só retoma com a autorização do dono", () => {
    const r = aguardar(base(), "autorizacao", "publicar", 5);
    if (!r.ok) throw new Error("falhou");
    expect(rotuloDaOrdem(r.ordem)).toBe("aguardando autorização");
    expect(retomar(r.ordem, 6)).toEqual({ ok: false, erro: "aguardando autorização do dono" });
    expect(retomar(r.ordem, 6, { autorizada: true }).ok).toBe(true);
    expect(retomar(base(), 6).ok).toBe(false);
  });
  it("429 do provedor coloca a ordem em aguardando recursos, sem bloquear", async () => {
    const salvas: string[] = [];
    const o = await executarOrdem(novaOrdem("maestro", "escreva um teste simples"), { cumprir: async () => { throw new ErroProvedor(429); }, salvar: (x) => salvas.push(String(x.fase)) });
    expect(o.fase).toBe("aguardando");
    expect(o.espera).toBe("recursos");
    expect(rotuloDaOrdem(o)).toBe("aguardando recursos");
  });
  it("reprovada pelo revisor aparece como reprovada", () => {
    const o = { ...base(), fase: "bloqueada" as const, revisao: { por: "honor", veredito: "reprovado" as const, motivo: "x", quando: 1 } };
    expect(rotuloDaOrdem(o)).toBe("reprovada");
  });
});
