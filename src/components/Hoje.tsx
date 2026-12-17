"use client";

import { useMemo, useState, type ReactNode } from "react";
import { addTask, atrasadas, conflitos, dataBR, doDia, horarioLivre, moveTask, PRIO_NOME, proxima, removeTask, semana, toggleTask, toMin } from "@/lib/agenda";
import { somaDias } from "@/lib/calc";
import type { State } from "@/lib/store";
import { estilo } from "@/lib/estilo";
import Widgets from "./Widgets";

const DIA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const diaSemana = (iso: string) => DIA[new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))).getDay()];

type Props = {
  state: State;
  onChange: (fn: (s: State) => State) => void;
  hojeIso: string;
  agoraMin: number;
  /** painéis de missões e metas, mostrados abaixo da agenda */
  extra: ReactNode;
  onAgente: (id: string) => void;
  onAbrir: (tab: "conexoes" | "chat") => void;
};

export default function Hoje({ state, onChange, hojeIso, agoraMin, extra, onAgente, onAbrir }: Props) {
  const [dia, setDia] = useState(hojeIso);
  const [texto, setTexto] = useState("");
  const [hora, setHora] = useState("");
  const [dur, setDur] = useState(30);
  const [prio, setPrio] = useState<1 | 2 | 3>(2);
  const [aviso, setAviso] = useState("");

  const lista = useMemo(() => doDia(state, dia), [state, dia]);
  const conf = useMemo(() => conflitos(state, dia), [state, dia]);
  const atras = useMemo(() => atrasadas(state, hojeIso), [state, hojeIso]);
  const sem = useMemo(() => semana(state, hojeIso), [state, hojeIso]);
  const prox = useMemo(() => proxima(state, hojeIso, agoraMin), [state, hojeIso, agoraMin]);
  const emConflito = new Set(conf.flatMap(([a, b]) => [a.id, b.id]));
  const feitas = lista.filter((t) => t.feito).length;

  return (
    <div className="panel hoje" role="tabpanel">
      <Widgets state={state} hojeIso={hojeIso} onAgente={onAgente} onAbrir={onAbrir} />
      <div className="agora" role="status">
        {prox ? (
          <>
            <span>Próximo compromisso</span>
            <b>
              {prox.hora} · {prox.texto}
            </b>
          </>
        ) : (
          <>
            <span>Agenda de hoje</span>
            <b>Nada marcado para o resto do dia</b>
          </>
        )}
      </div>

      <div className="week" role="group" aria-label="Semana">
        {sem.map((d) => (
          <button key={d.data} className={`${d.data === dia ? "on" : ""} ${d.data === hojeIso ? "now" : ""}`} aria-pressed={d.data === dia} onClick={() => setDia(d.data)} aria-label={`${diaSemana(d.data)} ${dataBR(d.data)}, ${d.total} ${d.total === 1 ? "tarefa" : "tarefas"}`}>
            <small>{diaSemana(d.data)}</small>
            <b>{d.data.slice(8)}</b>
            <i ref={estilo({ "--p": d.total ? d.feitas / d.total : 0 })} data-has={d.total > 0 || undefined} />
          </button>
        ))}
      </div>

      {atras.length > 0 && (
        <div className="atraso" role="alert">
          <p>
            {atras.length} {atras.length === 1 ? "tarefa atrasada" : "tarefas atrasadas"}.
          </p>
          <button className="ghost" onClick={() => onChange((s) => atras.reduce((acc, t) => moveTask(acc, t.id, hojeIso), s))}>
            Mover para hoje
          </button>
        </div>
      )}

      <h3 className="sec first">
        {dia === hojeIso ? "Hoje" : dia === somaDias(hojeIso, 1) ? "Amanhã" : `${diaSemana(dia)} ${dataBR(dia)}`}
        <small>
          {" "}
          {feitas}/{lista.length}
        </small>
      </h3>
      {conf.length > 0 && (
        <p className="note erro" role="status">
          Conflito de horário: {conf.map(([a, b]) => `${a.texto} e ${b.texto}`).join("; ")}.
        </p>
      )}
      {lista.length === 0 ? (
        <p className="empty">Dia livre. Escreva na barra de comandos, por exemplo: &quot;agende dentista amanhã às 14h&quot;.</p>
      ) : (
        <ul className="ledger tasks">
          {lista.map((t) => (
            <li key={t.id} className={`${t.feito ? "feito" : ""} p${t.prio}`}>
              <label>
                <input type="checkbox" checked={t.feito} onChange={() => onChange((s) => toggleTask(s, t.id))} />
                <span className="check" aria-hidden="true" />
                <span className="hora">{t.hora ?? "—"}</span>
                <span className="txt">
                  {t.texto}
                  <small>
                    {t.dur ? `${t.dur} min · ` : ""}prioridade {PRIO_NOME[t.prio]}
                    {emConflito.has(t.id) ? " · conflito" : ""}
                  </small>
                </span>
              </label>
              {!t.feito && (
                <button className="rm" title="Levar para amanhã" aria-label={`Levar para o dia seguinte: ${t.texto}`} onClick={() => onChange((s) => moveTask(s, t.id, somaDias(t.data, 1)))}>
                  ›
                </button>
              )}
              <button className="rm" aria-label={`Remover tarefa: ${t.texto}`} onClick={() => onChange((s) => removeTask(s, t.id))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="novo"
        onSubmit={(e) => {
          e.preventDefault();
          if (!texto.trim()) return;
          onChange((s) => addTask(s, { texto, data: dia, hora: hora || undefined, dur: hora ? dur : undefined, prio }));
          setTexto("");
          setHora("");
          setAviso("");
        }}
      >
        <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={90} placeholder="Nova tarefa neste dia" aria-label="Nova tarefa" />
        <label className="field">
          <span>Hora</span>
          <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
        </label>
        <label className="field">
          <span>Duração</span>
          <select value={dur} onChange={(e) => setDur(Number(e.target.value))}>
            {[15, 30, 45, 60, 90, 120].map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Prioridade</span>
          <select value={prio} onChange={(e) => setPrio(Number(e.target.value) as 1 | 2 | 3)}>
            <option value={1}>Alta</option>
            <option value={2}>Média</option>
            <option value={3}>Baixa</option>
          </select>
        </label>
        <div className="novo-act">
          <button type="button" className="ghost" onClick={() => {
            const h = horarioLivre(state, dia, dur, dia === hojeIso ? Math.max(agoraMin, toMin("07:00")) : undefined);
            if (h) { setHora(h); setAviso(`Primeiro horário livre: ${h}.`); } else setAviso("Sem intervalo livre nesse dia.");
          }}>
            Achar horário livre
          </button>
          <button type="submit" disabled={!texto.trim()}>
            Adicionar
          </button>
        </div>
        {aviso && <p className="note" role="status">{aviso}</p>}
      </form>

      {extra}
    </div>
  );
}
