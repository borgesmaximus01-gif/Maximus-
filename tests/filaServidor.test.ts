import { describe, expect, it } from "vitest";
import { ArmazemMemoria, Fila, LIMITE_TAREFAS } from "@/lib/filaServidor";

const nova = (t0 = { v: 1_000 }) => { let n = 0; const f = new Fila(new ArmazemMemoria(), () => t0.v, () => `id${++n}`); return { f, t0 }; };

describe("fila persistente do servidor", () => {
  it("é idempotente pela chave", async () => {
    const { f } = nova();
    const a = await f.enfileirar({ chave: "k1", tipo: "ordem", carga: "x" });
    const b = await f.enfileirar({ chave: "k1", tipo: "ordem", carga: "y" });
    expect(a.nova).toBe(true);
    expect(b.nova).toBe(false);
    expect(b.tarefa.id).toBe(a.tarefa.id);
    expect(await f.listar()).toHaveLength(1);
  });
  it("pega, conclui e não entrega a mesma tarefa duas vezes", async () => {
    const { f } = nova();
    await f.enfileirar({ chave: "k", tipo: "t", carga: "c" });
    const t = await f.pegar();
    expect(t?.estado).toBe("executando");
    expect(await f.pegar()).toBeNull();
    expect(await f.concluir(t!.id, "ok")).toBe(true);
    expect((await f.listar())[0]).toMatchObject({ estado: "concluida", resultado: "ok" });
  });
  it("lease vencido devolve a tarefa à fila (recuperação de falha)", async () => {
    const { f, t0 } = nova();
    await f.enfileirar({ chave: "k", tipo: "t", carga: "c" });
    const a = await f.pegar(1000);
    t0.v += 1500;
    const b = await f.pegar(1000);
    expect(b?.id).toBe(a?.id);
    expect(b?.tentativas).toBe(2);
  });
  it("falha reagenda com espera crescente e encerra ao esgotar tentativas", async () => {
    const { f, t0 } = nova();
    await f.enfileirar({ chave: "k", tipo: "t", carga: "c", maxTentativas: 2 });
    const a = await f.pegar();
    await f.falhar(a!.id, "429");
    expect(await f.pegar()).toBeNull(); // ainda na espera
    t0.v += 6000;
    const b = await f.pegar();
    expect(b?.tentativas).toBe(2);
    const fim = await f.falhar(b!.id, "429 de novo");
    expect(fim?.estado).toBe("falhou");
    expect(await f.pegar()).toBeNull();
  });
  it("conclui só tarefa em execução", async () => {
    const { f } = nova();
    const { tarefa } = await f.enfileirar({ chave: "k", tipo: "t", carga: "c" });
    expect(await f.concluir(tarefa.id, "x")).toBe(false);
  });
  it("tem teto: descarta terminadas antigas e recusa quando só há ativas", async () => {
    const { f } = nova();
    for (let i = 0; i < LIMITE_TAREFAS; i++) await f.enfileirar({ chave: `k${i}`, tipo: "t", carga: "c" });
    await expect(f.enfileirar({ chave: "extra", tipo: "t", carga: "c" })).rejects.toThrow(/cheia/);
    const t = await f.pegar();
    await f.concluir(t!.id, "ok");
    await f.enfileirar({ chave: "extra", tipo: "t", carga: "c" });
    expect((await f.listar()).length).toBe(LIMITE_TAREFAS);
  });
  it("detecta escrita concorrente pela versão", async () => {
    const arm = new ArmazemMemoria();
    const d = await arm.ler();
    expect(await arm.gravar({ ...d, versao: 1 }, 0)).toBe(true);
    expect(await arm.gravar({ ...d, versao: 1 }, 0)).toBe(false);
  });
});
