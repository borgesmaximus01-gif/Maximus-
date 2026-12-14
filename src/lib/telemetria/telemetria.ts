import type { Trace } from "../aprendizado/traces";

/**
 * Telemetria do que o Maximus de fato fez, calculada dos traces (nada novo é gravado só para isso).
 * Medido: latência, quedas, acertos, chamadas por motor/modelo. ESTIMADO (e rotulado assim): tokens (caracteres ÷ 3,6) e energia (precisa dos watts que você informar).
 * NÃO medido, porque o navegador não permite: uso de CPU e de GPU por processo, temperatura, VRAM. Só se mostra o que existe.
 * Custo: o Maximus só usa cotas gratuitas e o seu próprio aparelho, então o custo registrado é R$ 0,00 por construção; isto não lê a fatura de nenhum provedor.
 */
export const estimarTokens = (texto: string) => Math.max(1, Math.ceil(texto.length / 3.6));
export const motorDe = (modelo: string) => (modelo.includes(" · ") ? modelo.split(" · ")[0] : modelo) || "desconhecido";

export type Eixo = "agente" | "tarefa" | "modelo" | "motor" | "origem";
export type Linha = { chave: string; n: number; taxaOk: number; msMedio: number; msP95: number; tokEnt: number; tokSai: number; tokPorSeg: number | null; quedas: number; custoReais: 0; energiaWh: number | null };

const bom = (t: Trace) => (t.feedback ? t.feedback === "bom" : t.auto.ok);
const p95 = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)] : 0; };

export function chaves(t: Trace, eixo: Eixo): string[] {
  switch (eixo) {
    case "agente": return [t.agente ?? (t.origem === "chat" ? "chat" : "max")];
    case "tarefa": return [t.tarefa];
    case "origem": return [t.origem];
    case "modelo": return t.modelos.length ? t.modelos : ["(sem modelo identificado)"];
    case "motor": return t.modelos.length ? [...new Set(t.modelos.map(motorDe))] : ["(sem modelo identificado)"];
  }
}
export function relatorio(traces: Trace[], eixo: Eixo, o: { watts?: number | null; desde?: number } = {}): Linha[] {
  const g = new Map<string, Trace[]>();
  for (const t of traces) {
    if (o.desde && t.quando < o.desde) continue;
    for (const k of chaves(t, eixo)) g.set(k, [...(g.get(k) ?? []), t]);
  }
  return [...g.entries()].map(([chave, ts]) => {
    const ms = ts.map((t) => t.ms);
    const tokSai = ts.reduce((a, t) => a + (t.tok?.s ?? 0), 0);
    const totalMs = ms.reduce((a, b) => a + b, 0);
    return {
      chave, n: ts.length, taxaOk: ts.filter(bom).length / ts.length, msMedio: Math.round(totalMs / ts.length), msP95: p95(ms),
      tokEnt: ts.reduce((a, t) => a + (t.tok?.e ?? 0), 0), tokSai, tokPorSeg: tokSai > 0 && totalMs > 0 ? Math.round((tokSai / (totalMs / 1000)) * 10) / 10 : null,
      quedas: ts.reduce((a, t) => a + t.caiu.length, 0), custoReais: 0 as const,
      energiaWh: o.watts && o.watts > 0 ? Math.round(((o.watts * totalMs) / 3_600_000) * 1000) / 1000 : null,
    };
  }).sort((a, b) => b.n - a.n);
}
export function paraCsv(l: Linha[]): string {
  const cab = ["chave", "chamadas", "taxa_acerto", "ms_medio", "ms_p95", "tokens_entrada_est", "tokens_saida_est", "tokens_por_s_est", "quedas", "custo_reais", "energia_wh_est"];
  const esc = (v: unknown) => { const s = v === null ? "" : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cab.join(","), ...l.map((r) => [r.chave, r.n, r.taxaOk.toFixed(3), r.msMedio, r.msP95, r.tokEnt, r.tokSai, r.tokPorSeg, r.quedas, r.custoReais, r.energiaWh].map(esc).join(","))].join("\n");
}

/** Leitura instantânea do que o navegador oferece. Campos ausentes ficam nulos: nunca se inventa medida. */
export type Amostra = { quando: number; heapMB: number | null; heapLimiteMB: number | null; nucleos: number | null; memoriaGB: number | null; bateria: number | null };
export async function amostrar(): Promise<Amostra> {
  const perf = (typeof performance === "undefined" ? undefined : performance) as (Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }) | undefined;
  const nav = (typeof navigator === "undefined" ? undefined : navigator) as (Navigator & { deviceMemory?: number; getBattery?: () => Promise<{ level: number }> }) | undefined;
  let bateria: number | null = null;
  try { bateria = nav?.getBattery ? Math.round((await nav.getBattery()).level * 100) : null; } catch { /* sem permissão */ }
  return { quando: Date.now(), heapMB: perf?.memory ? Math.round(perf.memory.usedJSHeapSize / 1048576) : null, heapLimiteMB: perf?.memory ? Math.round(perf.memory.jsHeapSizeLimit / 1048576) : null, nucleos: nav?.hardwareConcurrency ?? null, memoriaGB: nav?.deviceMemory ?? null, bateria };
}
