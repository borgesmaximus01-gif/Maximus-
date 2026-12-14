"use client";

import { useEffect, useState } from "react";
import { lerTraces, type Trace } from "@/lib/aprendizado/traces";
import { amostrar, paraCsv, relatorio, type Amostra, type Eixo } from "@/lib/telemetria/telemetria";

const EIXOS: [Eixo, string][] = [["agente", "Agente"], ["tarefa", "Tarefa"], ["modelo", "Modelo"], ["motor", "Motor/provedor"], ["origem", "Origem"]];
const CHAVE_W = "maximus.telemetria.watts.v1";

/** Telemetria real a partir dos traces: latência, tokens (estimados), quedas, acertos e custo. O que o navegador não mede aparece como "não medido". */
export default function TelemetriaPainel() {
  const [traces, setTraces] = useState<Trace[]>([]);
  const [eixo, setEixo] = useState<Eixo>("agente");
  const [watts, setWatts] = useState("");
  const [am, setAm] = useState<Amostra | null>(null);
  useEffect(() => { setTraces(lerTraces()); try { setWatts(localStorage.getItem(CHAVE_W) ?? ""); } catch { /* sem armazenamento */ } void amostrar().then(setAm); }, []);
  const w = Number(watts.replace(",", "."));
  const linhas = relatorio(traces, eixo, { watts: w > 0 ? w : null });
  const baixar = () => {
    const url = URL.createObjectURL(new Blob([paraCsv(linhas)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = `telemetria-${eixo}.csv`; a.click(); URL.revokeObjectURL(url);
  };
  return (
    <section aria-label="Telemetria">
      <h3 className="h3">Telemetria</h3>
      <p className="note">Calculada dos seus traces. Latência, quedas e acertos são medidos; tokens e energia são estimativas; custo é R$ 0,00 porque o Maximus só usa cotas gratuitas e o seu aparelho (isto não lê a fatura de nenhum provedor). Uso de CPU e GPU por processo, temperatura e VRAM: não medidos, o navegador não permite.</p>
      {am && <p className="note" role="status">Agora: memória do JavaScript {am.heapMB === null ? "não medida neste navegador" : `${am.heapMB} MB de ${am.heapLimiteMB} MB`} · núcleos {am.nucleos ?? "?"} · bateria {am.bateria === null ? "não informada" : `${am.bateria}%`}</p>}
      <div role="group" aria-label="Agrupar por" className="ideas-row">{EIXOS.map(([k, n]) => <button key={k} type="button" aria-pressed={eixo === k} onClick={() => setEixo(k)}>{n}</button>)}</div>
      <label className="field">Potência do seu aparelho em watts (opcional, para estimar a energia)<input inputMode="decimal" value={watts} onChange={(e) => { setWatts(e.target.value); try { localStorage.setItem(CHAVE_W, e.target.value); } catch { /* sem armazenamento */ } }} aria-label="Potência em watts" /></label>
      {linhas.length === 0 ? <p className="note">Sem dados ainda: converse com o Max ou rode o agente.</p> : (
        <>
          <table aria-label="Relatório de telemetria">
            <thead><tr><th>{EIXOS.find((e) => e[0] === eixo)![1]}</th><th>Chamadas</th><th>Acertos</th><th>Latência média</th><th>p95</th><th>Tokens (est.)</th><th>Tokens/s (est.)</th><th>Quedas</th><th>Custo</th><th>Energia (est.)</th></tr></thead>
            <tbody>{linhas.map((l) => <tr key={l.chave}><td>{l.chave}</td><td>{l.n}</td><td>{Math.round(l.taxaOk * 100)}%</td><td>{l.msMedio} ms</td><td>{l.msP95} ms</td><td>{l.tokEnt}/{l.tokSai}</td><td>{l.tokPorSeg ?? "—"}</td><td>{l.quedas}</td><td>R$ 0,00</td><td>{l.energiaWh === null ? "não medida" : `${l.energiaWh} Wh`}</td></tr>)}</tbody>
          </table>
          <button type="button" onClick={baixar}>Baixar CSV</button>
        </>
      )}
    </section>
  );
}
