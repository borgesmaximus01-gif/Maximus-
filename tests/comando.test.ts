import { describe, expect, it } from "vitest";
import { montarComando } from "@/lib/organizacao/comando";
import type { Ordem } from "@/lib/ordemTipos";

const o = (p: Partial<Ordem>): Ordem => ({ id: "x", agente: "prime", pedido: "p", criada: 1000, status: "trabalhando", ...p });

describe("central de comando", () => {
  it("sem ordens: tudo zerado e sem médias inventadas", () => {
    const c = montarComando([]);
    expect(c.total).toBe(0);
    expect(c.duracao.medianaMs).toBeNull();
    expect(c.geral.taxaAprovacao).toBeNull();
    expect(c.fontes).toEqual({ ia: 0, local: 0, semFonte: 0 });
  });
  it("agrega fases, fontes, esperas e durações reais", () => {
    const c = montarComando([
      o({ id: "a", status: "entregue", fase: "concluida", fonte: "ia", fim: 3000 }),
      o({ id: "b", status: "entregue", fase: "concluida", fonte: "local", fim: 2000, agente: "honor" }),
      o({ id: "c", fase: "aguardando", espera: "recursos" }),
      o({ id: "d", status: "falhou", fase: "bloqueada" }),
    ]);
    expect(c.total).toBe(4);
    expect(c.porFase).toMatchObject({ concluida: 2, aguardando: 1, bloqueada: 1 });
    expect(c.fontes).toEqual({ ia: 1, local: 1, semFonte: 0 });
    expect(c.esperas.recursos).toBe(1);
    expect(c.duracao).toEqual({ medianaMs: 1500, maxMs: 2000, amostra: 2 });
    expect(c.geral.concluidas).toBe(2);
    expect(c.geral.bloqueadas).toBe(1);
    expect(c.porAgente[0].agente).toBe("prime");
  });
  it("taxa de aprovação só conta revisões conclusivas", () => {
    const c = montarComando([
      o({ id: "a", fase: "concluida", status: "entregue", revisao: { veredito: "aprovado" } as Ordem["revisao"] }),
      o({ id: "b", fase: "concluida", status: "entregue", revisao: { veredito: "reprovado" } as Ordem["revisao"] }),
      o({ id: "c", fase: "concluida", status: "entregue" }),
    ]);
    expect(c.geral.revisadas).toBe(2);
    expect(c.geral.taxaAprovacao).toBe(0.5);
  });
});
