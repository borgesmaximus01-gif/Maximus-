"use client";

import { useEffect, useMemo, useState } from "react";
import { AGENTS } from "@/lib/agents";
import type { Ordem } from "@/lib/ordemTipos";
import { montarComando } from "@/lib/organizacao/comando";
import css from "./Escritorio.module.css";

type Linha = { provedor: string; usadoHoje: number; limiteDia: number; usadoUltimoMinuto: number; limiteMinuto: number; recusadas: number };
type Painel = { dia: string; escopo: string; provedores: Linha[] };

const seg = (ms: number | null) => (ms === null ? "sem dados" : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
const pct = (x: number | null) => (x === null ? "sem revisões" : `${Math.round(x * 100)}%`);
const nome = (id: string) => AGENTS[id]?.name ?? id;

/** Painel de comando: só números que o aparelho e o servidor registraram de fato. */
export default function CentralComando({ ordens }: { ordens: Ordem[] }) {
  const c = useMemo(() => montarComando(ordens), [ordens]);
  const [orc, setOrc] = useState<Painel | null | "indisponivel">(null);
  useEffect(() => {
    let vivo = true;
    fetch("/api/orcamento", { credentials: "same-origin" })
      .then((r) => (r.ok ? (r.json() as Promise<Painel>) : Promise.reject(new Error(String(r.status)))))
      .then((j) => vivo && setOrc(j))
      .catch(() => vivo && setOrc("indisponivel"));
    return () => { vivo = false; };
  }, [ordens.length]);

  return (
    <details className={css.aux} open>
      <summary>Central de comando: dados reais registrados</summary>
      {c.total === 0 ? (
        <p className="note" role="status">Nenhuma ordem registrada neste aparelho ainda. Dê uma ordem a um agente e os números aparecem aqui.</p>
      ) : (
        <>
          <ul className={css.totais} aria-label="Indicadores">
            <li><b>{c.geral.concluidas}</b>/{c.total} concluídas</li>
            <li><b>{c.geral.emAndamento}</b> em andamento</li>
            <li><b>{c.geral.bloqueadas}</b> bloqueadas</li>
            <li>aprovação <b>{pct(c.geral.taxaAprovacao)}</b></li>
            <li>tempo mediano <b>{seg(c.duracao.medianaMs)}</b></li>
            <li>retrabalhos <b>{c.geral.retrabalhos}</b></li>
          </ul>
          <p className="note">Entregas: {c.fontes.ia} com modelo de IA · {c.fontes.local} montadas localmente
            {c.esperas.recursos + c.esperas.autorizacao + c.esperas.dependencia > 0 && ` · aguardando: ${c.esperas.recursos} recursos, ${c.esperas.autorizacao} autorização, ${c.esperas.dependencia} dependência`}.</p>
          <ul className={css.totais} aria-label="Agentes mais ativos">
            {c.porAgente.map((p) => (<li key={p.agente}><b>{nome(p.agente)}</b> {p.ind.concluidas}/{p.ind.total}</li>))}
          </ul>
        </>
      )}
      <h4>Orçamento do servidor (custo zero)</h4>
      {orc === null && <p className="note" role="status">Consultando o servidor…</p>}
      {orc === "indisponivel" && <p className="note" role="status">Contadores do servidor indisponíveis agora (sem acesso ou sem rede).</p>}
      {orc && orc !== "indisponivel" && (
        <>
          <ul className={css.totais} aria-label="Orçamento por provedor">
            {orc.provedores.map((p) => (<li key={p.provedor}><b>{p.provedor}</b> {p.usadoHoje}/{p.limiteDia} hoje{p.recusadas ? ` · ${p.recusadas} recusadas` : ""}</li>))}
          </ul>
          <small className="note">{orc.escopo}</small>
        </>
      )}
    </details>
  );
}
