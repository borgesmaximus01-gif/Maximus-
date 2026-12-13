import type { Ordem } from "../ordemTipos";
import { faseDe, indicadores, type Indicadores } from "./fila";

/**
 * Central de comando: só agrega o que as ordens realmente registraram (fase, fonte, tempos, revisão).
 * Nada aqui é estimado ou inventado; sem amostra, o valor é null e a tela diz "sem dados".
 */
export type PorAgente = { agente: string; ind: Indicadores };
export type Comando = {
  total: number;
  porFase: Record<string, number>;
  /** de onde veio a entrega: modelo real (ia) ou montagem local; só ordens entregues */
  fontes: { ia: number; local: number; semFonte: number };
  esperas: { dependencia: number; recursos: number; autorizacao: number };
  geral: Indicadores;
  duracao: { medianaMs: number | null; maxMs: number | null; amostra: number };
  porAgente: PorAgente[];
  recentes: { id: string; agente: string; fase: string; fonte?: string; duracaoMs?: number }[];
};

const mediana = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

export function montarComando(ordens: Ordem[], limiteAgentes = 8): Comando {
  const porFase: Record<string, number> = {};
  const fontes = { ia: 0, local: 0, semFonte: 0 };
  const esperas = { dependencia: 0, recursos: 0, autorizacao: 0 };
  const duracoes: number[] = [];
  for (const o of ordens) {
    const f = faseDe(o);
    porFase[f] = (porFase[f] ?? 0) + 1;
    if (f === "concluida") {
      if (o.fonte === "ia") fontes.ia++;
      else if (o.fonte === "local") fontes.local++;
      else fontes.semFonte++;
      if (o.fim !== undefined && o.fim >= o.criada) duracoes.push(o.fim - o.criada);
    }
    if (f === "aguardando" && o.espera) esperas[o.espera]++;
  }
  const ids = [...new Set(ordens.map((o) => o.agente))];
  const porAgente = ids
    .map((agente) => ({ agente, ind: indicadores(agente, ordens) }))
    .sort((a, b) => b.ind.total - a.ind.total || a.agente.localeCompare(b.agente))
    .slice(0, limiteAgentes);
  const geral = ids.reduce<Indicadores>((acc, id) => {
    const i = indicadores(id, ordens);
    return {
      total: acc.total + i.total, concluidas: acc.concluidas + i.concluidas, bloqueadas: acc.bloqueadas + i.bloqueadas,
      emAndamento: acc.emAndamento + i.emAndamento, revisadas: acc.revisadas + i.revisadas, aprovadas: acc.aprovadas + i.aprovadas,
      reprovacoes: acc.reprovacoes + i.reprovacoes, retrabalhos: acc.retrabalhos + i.retrabalhos, taxaAprovacao: null, tempoMedioMs: null, amostra: acc.amostra + i.amostra,
    };
  }, { total: 0, concluidas: 0, bloqueadas: 0, emAndamento: 0, revisadas: 0, aprovadas: 0, reprovacoes: 0, retrabalhos: 0, taxaAprovacao: null, tempoMedioMs: null, amostra: 0 });
  geral.taxaAprovacao = geral.revisadas ? geral.aprovadas / geral.revisadas : null;
  geral.tempoMedioMs = duracoes.length ? Math.round(duracoes.reduce((a, b) => a + b, 0) / duracoes.length) : null;
  return {
    total: ordens.length,
    porFase,
    fontes,
    esperas,
    geral,
    duracao: { medianaMs: mediana(duracoes), maxMs: duracoes.length ? Math.max(...duracoes) : null, amostra: duracoes.length },
    porAgente,
    recentes: [...ordens].sort((a, b) => b.criada - a.criada).slice(0, 6).map((o) => ({
      id: o.id, agente: o.agente, fase: faseDe(o), fonte: o.fonte,
      duracaoMs: o.fim !== undefined && o.fim >= o.criada ? o.fim - o.criada : undefined,
    })),
  };
}
