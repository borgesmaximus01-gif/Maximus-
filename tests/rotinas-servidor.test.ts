import { describe, expect, it } from "vitest";
import { criarRotina, type Rotina } from "@/lib/proativo/rotinas";
import { aplicarResultado, exportarPacote, lerPacote, mesclar, rodarNoServidor } from "@/lib/proativo/servidor";
import { emptyState, type State } from "@/lib/store";
import type { Inferir } from "@/lib/ciclo/inferencia";

const d = (s: string) => new Date(s).getTime();
const st = (): State => ({ ...emptyState(), tarefas: [{ id: "t1", texto: "Pagar boleto", data: "2026-12-10", prio: 1, feito: false }] });
const criar = (agora: number, n: Parameters<typeof criarRotina>[1]) => criarRotina([], n, agora);
const pacote = (rotinas: Rotina[]) => lerPacote(exportarPacote(rotinas, [], st(), d("2026-12-14T07:00:00")));
const ok: Inferir = async () => ({ ok: true, texto: "Resumo do agente: tudo em dia.", tentativas: [], fallback: [] });

describe("rotinas com o app fechado (servidor)", () => {
  it("o pacote exportado volta igual e recusa lixo", () => {
    const p = pacote(criar(d("2026-12-14T06:00:00"), { nome: "Atrasadas", cron: "0 7 * * *", acao: "atrasadas" }));
    expect(p.rotinas).toHaveLength(1);
    expect(p.state.tarefas[0].texto).toBe("Pagar boleto");
    expect(() => lerPacote("{}")).toThrow();
    expect(() => lerPacote(JSON.stringify({ v: 1, gerado: 1, rotinas: [], alertas: [], state: { x: 1 } }))).toThrow();
  });
  it("executa o que venceu, alerta tarefa atrasada e agenda a próxima; não repete no passo seguinte (reinício)", async () => {
    const p = pacote(criar(d("2026-12-14T06:00:00"), { nome: "Atrasadas", cron: "0 7 * * *", acao: "atrasadas" }));
    const r1 = await rodarNoServidor(p, { agora: new Date("2026-12-14T07:10:00") });
    expect(r1.executadas).toEqual(["Atrasadas"]);
    expect(r1.novosAlertas).toBe(1);
    expect(r1.pacote.alertas[0].titulo).toContain("Pagar boleto");
    expect(r1.pacote.rotinas[0].proxima).toBe(d("2026-12-15T07:00:00"));
    // "reinicialização": outro processo recebe só o pacote gravado
    const r2 = await rodarNoServidor(lerPacote(JSON.stringify(r1.pacote)), { agora: new Date("2026-12-14T07:30:00") });
    expect(r2.executadas).toEqual([]);
    expect(r2.pacote.alertas).toHaveLength(1);
  });
  it("rotina de agente usa a inferência real injetada; sem inferência falha com motivo e não inventa", async () => {
    const p = pacote(criar(d("2026-12-14T06:00:00"), { nome: "Resumo", cron: "0 7 * * *", acao: "agente", pedido: "Resuma meu dia" }));
    const a = await rodarNoServidor(p, { agora: new Date("2026-12-14T07:05:00"), inferir: ok });
    expect(a.pacote.rotinas[0].ultima?.ok).toBe(true);
    expect(a.pacote.alertas[0].detalhe).toContain("tudo em dia");
    const b = await rodarNoServidor(p, { agora: new Date("2026-12-14T07:05:00") });
    expect(b.pacote.rotinas[0].ultima?.ok).toBe(false);
    expect(b.pacote.alertas).toHaveLength(0);
    const ruim: Inferir = async () => ({ ok: false, tentativas: [], fallback: [], motivo: "nenhum provedor da cadeia tem chave configurada" });
    const c = await rodarNoServidor(p, { agora: new Date("2026-12-14T07:05:00"), inferir: ruim });
    expect(c.pacote.rotinas[0].ultima?.resumo).toContain("chave");
  });
  it("perdidas enquanto o servidor ficou parado viram uma execução com a contagem", async () => {
    const p = pacote(criar(d("2026-12-10T06:00:00"), { nome: "Atrasadas", cron: "0 7 * * *", acao: "atrasadas" }));
    const r = await rodarNoServidor(p, { agora: new Date("2026-12-14T07:10:00") });
    expect(r.executadas).toHaveLength(1);
    expect(r.pacote.rotinas[0].ultima?.perdidas).toBeGreaterThanOrEqual(3);
  });
  it("mesclar: definição vem do dono, andamento vem do servidor (mesma rotina) e rotina nova entra", async () => {
    const base = criar(d("2026-12-14T06:00:00"), { nome: "A", cron: "0 7 * * *", acao: "atrasadas" });
    const rodou = (await rodarNoServidor(pacote(base), { agora: new Date("2026-12-14T07:10:00") })).pacote;
    const nova = criar(d("2026-12-14T07:11:00"), { nome: "B", cron: "0 9 * * *", acao: "atrasadas" });
    const semente = pacote([{ ...base[0], nome: "A renomeada" }, ...nova]);
    const m = mesclar(semente, rodou);
    expect(m.rotinas[0].nome).toBe("A renomeada");
    expect(m.rotinas[0].ultima?.quando).toBe(rodou.rotinas[0].ultima?.quando);
    expect(m.rotinas[0].proxima).toBe(rodou.rotinas[0].proxima);
    expect(m.rotinas).toHaveLength(2);
    expect(m.alertas).toHaveLength(1);
  });
  it("aplicarResultado traz alertas e andamento do servidor para o app, sem duplicar", async () => {
    const base = criar(d("2026-12-14T06:00:00"), { nome: "A", cron: "0 7 * * *", acao: "atrasadas" });
    const srv = (await rodarNoServidor(pacote(base), { agora: new Date("2026-12-14T07:10:00") })).pacote;
    const um = aplicarResultado({ rotinas: base, alertas: [] }, srv);
    expect(um.alertas).toHaveLength(1);
    expect(um.rotinas[0].ultima?.ok).toBe(true);
    expect(aplicarResultado(um, srv).alertas).toHaveLength(1);
  });
});
