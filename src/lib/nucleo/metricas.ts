import { z } from "../zod";

/**
 * Métricas MEDIDAS de cada modelo, alimentadas só por inferências reais (conversa, "Testar os modelos", bateria).
 * As estimativas do catálogo (modelos.ts) são só o ponto de partida: quanto mais chamadas reais, menos peso elas têm.
 * Chave: `host|modelo` (o mesmo modelo por dois provedores é medido separadamente).
 */
export type Stat = {
  n: number; // tentativas
  ok: number;
  /** falhas de configuração (401/403/404): não dizem nada sobre a qualidade do modelo */
  config: number;
  limite: number; // 429
  queda: number; // 5xx, rede, prazo
  vazio: number;
  seqFalhas: number; // falhas seguidas até agora
  lat: number; // média móvel (ms) só das chamadas que deram certo
  latMax: number;
  qn: number; // avaliações de qualidade
  qual: number; // média móvel 0..1
  ultimoOk: number; // epoch ms
  ultimoErro: number;
  ultimoStatus: number;
};
export type Metricas = Record<string, Stat>;

const Num = z.number().finite();
const StatSchema = z.object({ n: Num, ok: Num, config: Num, limite: Num, queda: Num, vazio: Num, seqFalhas: Num, lat: Num, latMax: Num, qn: Num, qual: Num, ultimoOk: Num, ultimoErro: Num, ultimoStatus: Num }).strict();
const MetricasSchema = z.record(z.string().max(160), StatSchema);

export const novoStat = (): Stat => ({ n: 0, ok: 0, config: 0, limite: 0, queda: 0, vazio: 0, seqFalhas: 0, lat: 0, latMax: 0, qn: 0, qual: 0, ultimoOk: 0, ultimoErro: 0, ultimoStatus: 0 });

export function chaveMetrica(base: string, modelo: string): string {
  let host = base;
  try {
    host = new URL(base).host;
  } catch {
    /* mantém */
  }
  return `${host}|${modelo}`;
}

export type Evento = { k: string; ok: boolean; ms: number; status?: number; vazio?: boolean; qualidade?: number; em?: number };
const ALFA = 0.3;

/** Soma um evento medido. Função pura: devolve um novo mapa. */
export function registrar(m: Metricas, e: Evento): Metricas {
  const s = { ...(m[e.k] ?? novoStat()) };
  const em = e.em ?? Date.now();
  if (e.qualidade !== undefined && e.ok) {
    const q = Math.min(1, Math.max(0, e.qualidade));
    s.qual = s.qn === 0 ? q : s.qual * (1 - ALFA) + q * ALFA;
    s.qn += 1;
  }
  if (e.ms >= 0 && e.status !== -1) {
    s.n += 1;
    s.ultimoStatus = e.status ?? (e.ok ? 200 : 0);
    if (e.ok && !e.vazio) {
      s.ok += 1;
      s.seqFalhas = 0;
      s.ultimoOk = em;
      s.lat = s.ok === 1 ? e.ms : s.lat * (1 - ALFA) + e.ms * ALFA;
      s.latMax = Math.max(s.latMax, e.ms);
    } else {
      s.seqFalhas += 1;
      s.ultimoErro = em;
      const st = e.status ?? 0;
      if (e.vazio) s.vazio += 1;
      else if (st === 401 || st === 403 || st === 404) s.config += 1;
      else if (st === 429) s.limite += 1;
      else s.queda += 1;
    }
  }
  return { ...m, [e.k]: s };
}

export type Estado = "nao_testado" | "ok" | "instavel" | "indisponivel";
export function estadoDe(s: Stat | undefined): Estado {
  if (!s || s.n === 0) return "nao_testado";
  if (s.seqFalhas >= 3 || (s.ok === 0 && s.n >= 2)) return "indisponivel";
  if (s.seqFalhas >= 1 || s.ok / s.n < 0.7) return "instavel";
  return "ok";
}

export type Prior = { disp: number; lat: number; qual: number };
export type Estimativa = Prior & { medido: boolean; amostras: number; confianca: number; estado: Estado };
const PESO_PRIOR = 3; // o palpite do catálogo vale como 3 chamadas

/** Mistura o palpite do catálogo com o que foi medido. Sem medição, devolve o palpite (marcado como não medido). */
export function estimar(s: Stat | undefined, prior: Prior): Estimativa {
  const estado = estadoDe(s);
  if (!s || s.n === 0) return { ...prior, medido: false, amostras: 0, confianca: 0, estado };
  // falha de configuração não conta contra a disponibilidade "do modelo", mas o deixa fora enquanto durar
  const efetivas = Math.max(0, s.n - s.config);
  const disp = (s.ok + prior.disp * PESO_PRIOR) / (efetivas + PESO_PRIOR);
  const wl = s.ok / (s.ok + PESO_PRIOR);
  const lat = s.ok > 0 ? s.lat * wl + prior.lat * (1 - wl) : prior.lat;
  const wq = s.qn / (s.qn + PESO_PRIOR);
  const qual = s.qn > 0 ? s.qual * wq + prior.qual * (1 - wq) : prior.qual;
  return { disp, lat, qual, medido: true, amostras: s.n, confianca: s.n / (s.n + PESO_PRIOR), estado };
}

/** Resumo compacto que viaja ao servidor (cabeçalho): [n, ok, lat ms, qual 0..1, qn, seqFalhas], no máximo 8 modelos. */
export type Resumo = Record<string, [number, number, number, number, number, number]>;
export function resumir(m: Metricas, chaves: string[]): Resumo {
  const r: Resumo = {};
  for (const k of chaves.slice(0, 8)) {
    const s = m[k];
    if (s && s.n > 0) r[k.slice(0, 100)] = [s.n, s.ok, Math.round(s.lat), Math.round(s.qual * 100) / 100, s.qn, s.seqFalhas];
  }
  return r;
}
/** Reconstrói as estatísticas a partir do resumo recebido (o servidor valida o formato antes). */
export function desresumir(r: Resumo): Metricas {
  const m: Metricas = {};
  for (const [k, [n, ok, lat, qual, qn, seq]] of Object.entries(r)) m[k] = { ...novoStat(), n, ok: Math.min(ok, n), lat, latMax: lat, qual: Math.min(1, Math.max(0, qual)), qn, seqFalhas: Math.min(seq, n) };
  return m;
}

/* ------------------------------------------------------------ armazenamento (navegador) */
const CHAVE_LS = "maximus.metricas.v1";
type Armazem = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const ls = (): Armazem | null => (typeof localStorage === "undefined" ? null : localStorage);

export function lerMetricas(a: Armazem | null = ls()): Metricas {
  if (!a) return {};
  try {
    const p = MetricasSchema.safeParse(JSON.parse(a.getItem(CHAVE_LS) ?? "{}"));
    return p.success ? p.data : {};
  } catch {
    return {};
  }
}
export function gravarEvento(e: Evento, a: Armazem | null = ls()) {
  if (!a) return;
  const novo = registrar(lerMetricas(a), e);
  const chaves = Object.keys(novo);
  if (chaves.length > 40) delete novo[chaves[0]]; // teto de modelos acompanhados
  try {
    a.setItem(CHAVE_LS, JSON.stringify(novo));
  } catch {
    /* sem espaço */
  }
}
export function apagarMetricas(a: Armazem | null = ls()) {
  a?.removeItem(CHAVE_LS);
}
