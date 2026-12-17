"use client";

import { useEffect, useState } from "react";
import { AGENT_IDS, AGENTS } from "@/lib/agents";
import { criar, excluir, logDe, pausar, rotinas, type EntradaLog, type Rotina } from "@/lib/rotinas";

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

/** Rotinas dos agentes (só internas, só com o app aberto). Cada uma tem hora, dias, limite diário, pausa, exclusão e log. */
export default function RotinasPainel() {
  const [lista, setLista] = useState<Rotina[]>([]);
  const [log, setLog] = useState<EntradaLog[]>([]);
  const [erro, setErro] = useState("");
  const recarrega = () => { setLista(rotinas(localStorage)); setLog(logDe(localStorage).slice(-5).reverse()); };
  useEffect(() => { recarrega(); const t = setInterval(recarrega, 15_000); return () => clearInterval(t); }, []);
  return (
    <article className="widget" aria-label="Rotinas dos agentes">
      <h3>Rotinas</h3>
      <p>Rodam só com o MAXIMUS aberto e só fazem coisas internas (relatório do dia, lembrete). Nada é enviado.</p>
      <ul>
        {lista.map((r) => (
          <li key={r.id}>
            {r.nome} · {AGENTS[r.agente]?.name ?? r.agente} · {r.hora} · {r.dias.length ? r.dias.map((d) => DIAS[d]).join(",") : "todo dia"} · {r.ativa ? "ativa" : "pausada"}{" "}
            <button type="button" className="ghost" onClick={() => { pausar(localStorage, r.id, !r.ativa); recarrega(); }}>{r.ativa ? "pausar" : "ativar"}</button>{" "}
            <button type="button" className="ghost" onClick={() => { excluir(localStorage, r.id); recarrega(); }}>excluir</button>
          </li>
        ))}
        {!lista.length && <li>Nenhuma rotina.</li>}
      </ul>
      <form className="linha-form" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const r = criar(localStorage, { nome: String(f.get("nome") ?? ""), agente: String(f.get("agente") ?? ""), tipo: f.get("tipo") === "lembrete" ? "lembrete" : "relatorio_dia", texto: String(f.get("texto") ?? ""), hora: String(f.get("hora") ?? ""), dias: f.getAll("dia").map(Number) });
        setErro(typeof r === "string" ? r : "");
        if (typeof r !== "string") e.currentTarget.reset();
        recarrega();
      }}>
        <input name="nome" aria-label="Nome da rotina" placeholder="Nome" maxLength={60} required />
        <select name="agente" aria-label="Agente" defaultValue="concordia">{AGENT_IDS.map((id) => <option key={id} value={id}>{AGENTS[id].name}</option>)}</select>
        <select name="tipo" aria-label="Tipo"><option value="relatorio_dia">relatório do dia</option><option value="lembrete">lembrete</option></select>
        <input name="texto" aria-label="Texto do lembrete" placeholder="Texto (lembrete)" maxLength={200} />
        <input name="hora" type="time" aria-label="Hora" defaultValue="08:00" required />
        <fieldset><legend>Dias (nenhum = todos)</legend>{DIAS.map((d, i) => <label key={d}><input type="checkbox" name="dia" value={i} /> {d}</label>)}</fieldset>
        <button type="submit" className="ask">Criar rotina</button>
      </form>
      {erro && <p role="status">{erro}</p>}
      {log.length > 0 && <><h4>Últimas execuções</h4><ul>{log.map((l) => <li key={`${l.chave}-${l.em}`}>{new Date(l.em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · {l.resultado}</li>)}</ul></>}
    </article>
  );
}
