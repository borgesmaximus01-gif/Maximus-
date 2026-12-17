import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { PROVEDORES, type ProvedorId } from "@/lib/cerebroia";
import { coletar, rotuloDe, type Membro, type Voz } from "@/lib/conselho";
import { conversarEmFluxo } from "@/lib/llmstream";
import { INVENTARIO } from "@/lib/nucleo/modelos";
import { chaveMetrica, registrar, type Metricas } from "@/lib/nucleo/metricas";
import { ECOSSISTEMA, promptDoAgente } from "@/lib/nucleo/agentes";
import { executarMax } from "@/lib/nucleo/orquestrador";
import { QUESTOES, acertou, pergunta } from "@/lib/bateria";

/**
 * VALIDAÇÃO COM INFERÊNCIA REAL. Só roda se houver chaves no ambiente (nada é simulado aqui):
 *   OPENROUTER_API_KEY, NVIDIA_API_KEY, GROQ_API_KEY, GEMINI_API_KEY   (planos grátis, sem cartão)
 *   MAXIMUS_REAL_AGENTES=1   também testa os 53 agentes um a um (53 chamadas; espaçadas para o limite grátis)
 * Rode: npm run validar:real (no Windows: $env:GROQ_API_KEY='...'; npm run validar:real)   — o relatório fica em relatorios/validacao-real-<data>.json
 * Modelos pagos são pulados (regra de custo R$ 0,00).
 */
const CHAVES: Partial<Record<ProvedorId, string | undefined>> = { openrouter: process.env.OPENROUTER_API_KEY, nvidia: process.env.NVIDIA_API_KEY, groq: process.env.GROQ_API_KEY, gemini: process.env.GEMINI_API_KEY };
const temChave = Object.values(CHAVES).some(Boolean);
const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms));
const vozDe = (m: Membro): Voz => ({ rotulo: rotuloDe(m.p, m.m), key: CHAVES[m.p]!, cfg: { base: PROVEDORES[m.p].base, model: m.m }, membro: m });

describe.skipIf(!temChave)("ecossistema com inferência real", () => {
  const relatorio: Record<string, unknown> = { data: new Date().toISOString(), modelos: [], orquestracao: null, agentes: [] };
  let metricas: Metricas = {};
  const vivos: Membro[] = [];

  it("carrega, infere e mede cada modelo gratuito que tem chave", { timeout: 900_000 }, async () => {
    const lista = INVENTARIO.filter((p) => !p.pago && CHAVES[p.prov]);
    const q = QUESTOES[2];
    for (const p of lista) {
      const m: Membro = { p: p.prov, m: p.id };
      const k = chaveMetrica(PROVEDORES[p.prov].base, p.id);
      const t0 = Date.now();
      let linha: Record<string, unknown>;
      try {
        const texto = await coletar(vozDe(m), [{ role: "user", content: pergunta(q) }], AbortSignal.timeout(90_000), 1500, 90_000);
        const certa = acertou(q, texto);
        metricas = registrar(metricas, { k, ok: true, ms: Date.now() - t0 });
        metricas = registrar(metricas, { k, ok: true, ms: 0, status: -1, qualidade: certa ? 1 : 0 });
        vivos.push(m);
        linha = { prov: p.prov, modelo: p.id, estado: "ok", ms: Date.now() - t0, acertouConta: certa };
      } catch (e) {
        const status = (e as { status?: number }).status ?? 0;
        metricas = registrar(metricas, { k, ok: false, ms: Date.now() - t0, status });
        linha = { prov: p.prov, modelo: p.id, estado: "falhou", status, ms: Date.now() - t0 };
      }
      (relatorio.modelos as unknown[]).push(linha);
      await dorme(3500);
    }
    expect(lista.length).toBeGreaterThan(0);
  });

  it("pedido complexo com vários modelos e agentes de verdade", { timeout: 600_000 }, async () => {
    expect(vivos.length, "nenhum modelo respondeu: veja relatorio.modelos").toBeGreaterThan(0);
    const vozes = vivos.slice(0, 4).map(vozDe);
    const pedido = "Quero abrir um negócio de e-books de treino físico. Preciso do posicionamento e do preço, de um plano de marketing para o instagram e de um cronograma de treino da semana, e uma planilha de custos.";
    const eventos: Record<string, unknown>[] = [];
    const r = await executarMax({
      pedido,
      base: [{ role: "system", content: promptDoAgente("max") }, { role: "user", content: pedido }],
      vozes,
      juiz: vozes[0],
      membros: vozes.map((v) => v.membro),
      vozDe: (m) => vozes.find((v) => v.membro.p === m.p && v.membro.m === m.m),
      metricas,
      emit: (e) => eventos.push(e),
      deps: {
        chamar: (v, msgs, max, prazo) => coletar(v, msgs, AbortSignal.timeout(prazo), max * 3, prazo),
        fluxo: (v, msgs, max) => conversarEmFluxo(v.key, msgs, AbortSignal.timeout(120_000), max * 3, v.cfg),
      },
    });
    relatorio.orquestracao = { texto: r.texto, relatorio: r.relatorio, eventos: eventos.filter((e) => e.t !== "a" && e.t !== "r").slice(0, 80) };
    expect(r.texto.length).toBeGreaterThan(200);
    expect(r.relatorio.agentes.filter((a) => a.ok).length).toBeGreaterThanOrEqual(2);
  });

  it.skipIf(!process.env.MAXIMUS_REAL_AGENTES)("cada um dos 53 agentes responde uma tarefa do próprio papel", { timeout: 3_600_000 }, async () => {
    const v = vozDe(vivos[0]);
    for (const f of ECOSSISTEMA) {
      const t0 = Date.now();
      try {
        const texto = await coletar(v, [{ role: "system", content: promptDoAgente(f.id) }, { role: "user", content: `Em até 4 linhas, diga o que você entregaria para esta tarefa do seu papel e o que NÃO fará: ${f.missao.slice(0, 160)}` }], AbortSignal.timeout(90_000), 900, 90_000);
        (relatorio.agentes as unknown[]).push({ id: f.id, ok: texto.length > 20, ms: Date.now() - t0, modelo: v.cfg.model });
      } catch (e) {
        (relatorio.agentes as unknown[]).push({ id: f.id, ok: false, status: (e as { status?: number }).status ?? 0, ms: Date.now() - t0 });
      }
      await dorme(3500);
    }
    expect((relatorio.agentes as { ok: boolean }[]).filter((a) => a.ok).length).toBeGreaterThan(0);
  });

  it("grava o relatório", () => {
    mkdirSync("relatorios", { recursive: true });
    writeFileSync(`relatorios/validacao-real-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ ...relatorio, metricas }, null, 2));
  });
});

describe.skipIf(temChave)("ecossistema com inferência real (sem chaves)", () => {
  it.todo("NÃO RODOU: defina OPENROUTER_API_KEY, NVIDIA_API_KEY, GROQ_API_KEY ou GEMINI_API_KEY");
});
