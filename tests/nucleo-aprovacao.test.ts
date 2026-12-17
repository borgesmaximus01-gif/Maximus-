import { describe, expect, it } from "vitest";
import { autorizar, canonico, donoAutorizado, emitirBilhete, H_DONO } from "@/lib/nucleo/aprovacao";

const env = { MAXIMUS_APROVACAO_SEGREDO: "segredo-de-teste-0123456789", MAXIMUS_DONO_TOKEN: "dono-token-de-teste-0123456789" };
const pedido = { agente: "elo", acao: "enviar_mensagem" as const, params: { para: "a@b.c", texto: "oi" } };

describe("aprovação validada no servidor", () => {
  it("negado nunca passa, livre sempre passa, aprovação sem bilhete não passa", async () => {
    expect(await autorizar({ agente: "rocky", acao: "enviar_mensagem", params: {} }, null, env)).toMatchObject({ ok: false });
    expect(await autorizar({ agente: "rocky", acao: "ler_dados", params: {} }, null, env)).toEqual({ ok: true });
    expect(await autorizar(pedido, null, env)).toMatchObject({ ok: false, motivo: "falta a aprovação do dono" });
  });
  it("sem segredo no servidor, falha fechada: não emite nem aceita", async () => {
    expect(await emitirBilhete(pedido, {})).toBeNull();
    expect(await autorizar(pedido, "v1.x.y", {})).toMatchObject({ ok: false });
  });
  it("bilhete vale uma vez, só para o mesmo agente, ação e parâmetros (ordem das chaves não importa)", async () => {
    const b = (await emitirBilhete(pedido, env))!;
    expect(await autorizar({ ...pedido, params: { texto: "oi", para: "a@b.c" } }, b, env)).toEqual({ ok: true });
    expect(await autorizar(pedido, b, env)).toMatchObject({ motivo: "bilhete já usado" });
    const b2 = (await emitirBilhete(pedido, env))!;
    expect(await autorizar({ ...pedido, params: { para: "outro@x.y", texto: "oi" } }, b2, env)).toMatchObject({ motivo: "os parâmetros mudaram depois da aprovação" });
    const b3 = (await emitirBilhete(pedido, env))!;
    expect(await autorizar({ ...pedido, agente: "courage" }, b3, env)).toMatchObject({ ok: false });
  });
  it("bilhete adulterado ou expirado é recusado; agente sem direito de pedir aprovação não recebe bilhete", async () => {
    const b = (await emitirBilhete(pedido, env))!;
    expect(await autorizar(pedido, b.slice(0, -2) + "xx", env)).toMatchObject({ motivo: "bilhete inválido" });
    expect(await autorizar(pedido, b, env, Date.now() + 6 * 60_000)).toMatchObject({ motivo: "bilhete expirado" });
    expect(await emitirBilhete({ agente: "aux01", acao: "enviar_mensagem", params: {} }, env)).toBeNull();
  });
  it("só o dono (token longo, comparação em tempo constante) emite", () => {
    const h = (v?: string) => new Headers(v ? { [H_DONO]: v } : {});
    expect(donoAutorizado(h(env.MAXIMUS_DONO_TOKEN), env)).toBe(true);
    expect(donoAutorizado(h("errado-errado-errado-errado"), env)).toBe(false);
    expect(donoAutorizado(h(), env)).toBe(false);
    expect(donoAutorizado(h("curto"), { MAXIMUS_DONO_TOKEN: "curto" })).toBe(false);
    expect(canonico({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe('{"a":[2,{"c":2,"d":1}],"b":1}');
  });
});
