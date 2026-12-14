"use client";

import { useEffect, useState } from "react";
import { analisar, darFeedback, gravarTraces, lerTraces, MIN_AMOSTRAS, type Trace } from "@/lib/aprendizado/traces";
import { ROTULO_TAREFA } from "@/lib/modelos";

/** Aprendizado contínuo: o que os traces deste aparelho mostram, e o botão que ensina o roteador (bom/ruim manda sobre a avaliação automática). */
export default function AprendizadoPainel() {
  const [traces, setTraces] = useState<Trace[]>([]);
  useEffect(() => setTraces(lerTraces()), []);
  const a = analisar(traces);
  const marcar = (id: string, f: "bom" | "ruim" | undefined) => { const n = darFeedback(traces, id, f); setTraces(n); gravarTraces(n); };
  const recentes = [...traces].reverse().slice(0, 12);
  return (
    <section aria-label="Aprendizado contínuo">
      <h3 className="h3">Aprendizado contínuo</h3>
      <p className="note">Cada resposta e cada execução do agente vira um trace (modelo real, tarefa, ferramentas, tempo, quedas). O roteador usa esses resultados, junto com os medidos em bateria, para escolher modelos. Só neste aparelho. A avaliação automática só pega falhas óbvias; o seu “bom/ruim” manda.</p>
      {a.total === 0 ? <p className="note">Nenhum trace ainda: converse com o Max ou rode o agente.</p> : (
        <>
          <p className="note" role="status">{a.total} trace(s), {a.comFeedback} com a sua avaliação.</p>
          {a.alertas.length > 0 && <ul aria-label="Alertas">{a.alertas.map((x) => <li key={x}>{x}</li>)}</ul>}
          {Object.keys(a.melhorPorTarefa).length > 0 && (
            <p className="note">Melhor modelo medido (mín. {MIN_AMOSTRAS} amostras): {Object.entries(a.melhorPorTarefa).map(([t, m]) => `${ROTULO_TAREFA[t as keyof typeof ROTULO_TAREFA]}: ${m}`).join(" · ")}</p>
          )}
          {a.modelos.length > 0 && (
            <table aria-label="Modelos por tarefa">
              <thead><tr><th>Modelo</th><th>Tarefa</th><th>Acertos</th><th>Tempo médio</th><th>Quedas</th></tr></thead>
              <tbody>{a.modelos.slice(0, 20).map((l) => <tr key={`${l.modelo}|${l.tarefa}`}><td>{l.modelo}</td><td>{ROTULO_TAREFA[l.tarefa]}</td><td>{l.ok}/{l.n}</td><td>{l.msMedio === null ? "—" : `${(l.msMedio / 1000).toFixed(1)} s`}</td><td>{l.quedas}</td></tr>)}</tbody>
            </table>
          )}
          {a.ferramentas.length > 0 && <p className="note">Ferramentas: {a.ferramentas.map((f) => `${f.nome} ${f.usos - f.falhas}/${f.usos}`).join(" · ")}</p>}
          {a.candidatasASkill.length > 0 && (
            <div role="region" aria-label="Sugestões de skill">
              <h4 className="h3">Pedidos que se repetem (candidatos a skill)</h4>
              <ul>{a.candidatasASkill.map((c) => <li key={c.ids[0]}>“{c.pedidoTipico}” — {c.vezes} vezes com {c.agente}{c.ferramentas.length ? ` (ferramentas: ${c.ferramentas.join(", ")})` : ""}. Vale virar uma skill.</li>)}</ul>
            </div>
          )}
          <ul aria-label="Traces recentes">
            {recentes.map((t) => (
              <li key={t.id}>
                <small>{new Date(t.quando).toLocaleString("pt-BR")} · {t.origem}{t.agente ? ` (${t.agente})` : ""} · {ROTULO_TAREFA[t.tarefa]} · {(t.ms / 1000).toFixed(1)} s · {t.feedback ? `você: ${t.feedback}` : `auto: ${t.auto.ok ? "ok" : "falhou"} (${t.auto.motivo})`}</small><br />
                {t.pedido}{" "}
                <button type="button" className="ghost" aria-pressed={t.feedback === "bom"} onClick={() => marcar(t.id, t.feedback === "bom" ? undefined : "bom")}>Bom</button>{" "}
                <button type="button" className="ghost" aria-pressed={t.feedback === "ruim"} onClick={() => marcar(t.id, t.feedback === "ruim" ? undefined : "ruim")}>Ruim</button>
              </li>
            ))}
          </ul>
          <button type="button" className="ghost" onClick={() => { setTraces([]); gravarTraces([]); }}>Apagar todos os traces</button>
        </>
      )}
    </section>
  );
}
