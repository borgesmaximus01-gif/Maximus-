"use client";

import { useState } from "react";
import { contratoDe } from "@/lib/organizacao/contrato";
import { ehNomeado, estadoComRevisoes, faseDe, indicadores, rotuloDaOrdem, type EstadoAgente } from "@/lib/organizacao/fila";
import { emergenciaAtiva } from "@/lib/emergencia";
import { executarEquipe, executarOrdem, type Sub } from "@/lib/organizacao/execucao";
import { cumprirOrdem, novaOrdem, inserirOrdem, ordensDe, substituirOrdem } from "@/lib/ordens";
import { AGENTS } from "@/lib/agents";
import type { State } from "@/lib/store";
import type { Ordem } from "@/lib/ordemTipos";
import css from "./Escritorio.module.css";

const ESTADO: Record<EstadoAgente, string> = { disponivel: "disponível", planejando: "planejando", executando: "executando", aguardando: "aguardando dependência", revisando: "revisando", concluido: "concluído", bloqueado: "bloqueado" };
const FASE = { planejando: "planejando", executando: "executando", aguardando: "aguardando", revisando: "em revisão", concluida: "concluída", bloqueada: "bloqueada" } as const;
const seg = (ms: number) => (ms < 90_000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60_000)} min`);

type Props = { id: string; state: State; hojeIso: string; onChange: (fn: (s: State) => State) => void; onFalar: (agente: string) => void };

/** Página do agente: contrato, estado real, indicadores medidos nas ordens e delegação direta pelo dono. */
export default function PaginaAgente({ id, state, hojeIso, onChange, onFalar }: Props) {
  const c = contratoDe(id);
  const [texto, setTexto] = useState("");
  const [critica, setCritica] = useState(false);
  const [equipe, setEquipe] = useState<Sub[]>([]);
  const [alvo, setAlvo] = useState("");
  const [tarefa, setTarefa] = useState("");
  if (!c) return null;
  const ordens = ordensDe(state);
  const ind = indicadores(id, ordens);
  const minhas = ordens.filter((o) => o.agente === id);
  const nomeado = ehNomeado(id);

  const delegar = () => {
    const t = texto.trim();
    if (t.length < 3) return;
    const o = { ...novaOrdem(id, t), de: "dono", critica: critica || undefined };
    onChange((s) => inserirOrdem(s, o));
    setTexto("");
    const agora = new Date();
    void executarOrdem(o, {
      salvar: (x) => onChange((s) => substituirOrdem(s, x)),
      emergencia: emergenciaAtiva,
      cumprir: async (agente, pedido) => {
        const r = await cumprirOrdem(agente, pedido, state, hojeIso, agora.getHours() * 60 + agora.getMinutes(), 300);
        return r;
      },
    }).catch(() => undefined);
  };

  const executarTime = () => {
    const t = texto.trim();
    if (t.length < 3 || !equipe.length) return;
    const pai: Ordem = { ...novaOrdem(id, t), de: "dono" };
    onChange((s) => inserirOrdem(s, pai));
    setTexto("");
    setEquipe([]);
    const agora = new Date();
    // as subordens e a mãe vão sendo gravadas no estado; a lista atual para as regras de ciclo é mantida em memória
    const vivas: Ordem[] = [pai, ...ordens];
    const salvar = (x: Ordem) => { const i = vivas.findIndex((y) => y.id === x.id); if (i >= 0) vivas[i] = x; else vivas.unshift(x); onChange((s) => substituirOrdem(s, x)); };
    void executarEquipe(pai, equipe, () => vivas, salvar, {
      salvar,
      emergencia: emergenciaAtiva,
      cumprir: (agente, pedido) => cumprirOrdem(agente, pedido, state, hojeIso, agora.getHours() * 60 + agora.getMinutes(), 300),
    }).catch(() => undefined);
  };

  return (
    <div className={css.detalhe} aria-live="polite">
      <p><strong>{c.nome}</strong> <small>{c.cargo} · {c.departamento} · {ESTADO[estadoComRevisoes(id, ordens)]}</small></p>
      <p className="note">{c.missao}</p>
      <p className="note">Responde a: {c.superior ? contratoDe(c.superior)?.nome : "você"}. Revisor: {c.revisor ? contratoDe(c.revisor)?.nome : "—"}. {c.podeReprovar ? "Pode reprovar entregas de outros." : ""}</p>
      <p className="note">Competências: {c.competencias.join(", ")}. Ferramentas: {c.ferramentas.join(", ")}.</p>
      <p className="note">Delega a: {c.delegaPara.length ? c.delegaPara.map((x) => contratoDe(x)?.nome ?? x).join(", ") : "ninguém"}. Teto: {c.chamadasPorDia} chamadas de modelo por dia.</p>
      {ind.amostra === 0 ? <p className="note">Sem ordens registradas neste aparelho: os indicadores aparecem depois da primeira ordem.</p> : <p>
        Indicadores (últimas {ind.amostra} ordens deste aparelho): {ind.concluidas} concluída(s), {ind.bloqueadas} bloqueada(s), {ind.emAndamento} em andamento
        {ind.taxaAprovacao !== null ? `; aprovação na revisão ${Math.round(ind.taxaAprovacao * 100)}% (${ind.revisadas} revisada(s))` : "; nenhuma revisão conclusiva ainda"}
        {ind.retrabalhos ? `; ${ind.retrabalhos} retrabalho(s)` : ""}
        {ind.tempoMedioMs !== null ? `; tempo médio ${seg(ind.tempoMedioMs)}` : ""}.
      </p>}
      {minhas.length > 0 && (
        <ul className="note">
          {minhas.slice(0, 5).map((o) => (
            <li key={o.id}>
              {rotuloDaOrdem(o)}: “{o.pedido.slice(0, 80)}”
              {o.revisao ? ` · ${o.revisao.por}: ${o.revisao.veredito === "indisponivel" ? "revisão indisponível (sem modelo)" : o.revisao.veredito}` : ""}
              {o.motivoBloqueio ? ` · ${o.motivoBloqueio}` : ""}
            </li>
          ))}
        </ul>
      )}
      {nomeado ? (
        <form className={css.coluna} onSubmit={(e) => { e.preventDefault(); delegar(); }}>
          <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300} placeholder={`Delegar a ${c.nome}`} aria-label={`Delegar tarefa a ${c.nome}`} />
          <label className="note"><input type="checkbox" checked={critica} onChange={(e) => setCritica(e.target.checked)} /> exigir revisão de {contratoDe(c.revisor ?? "honor")?.nome}</label>
          <button type="submit" className="ask" disabled={texto.trim().length < 3}>Delegar</button>
        </form>
      ) : (
        <p className="note">Auxiliar: recebe trabalho de {AGENTS[c.superior ?? ""]?.name}. Delegue ao superior.</p>
      )}
      {nomeado && c.delegaPara.length > 0 && (
        <div className={css.coluna}>
          <p className="note">Delegação em equipe: {c.nome} reparte a ordem acima, espera as entregas e consolida (só ao escopo do cargo: {c.delegaPara.length} destino(s)).</p>
          <select value={alvo} onChange={(e) => setAlvo(e.target.value)} aria-label="Delegar a">
            <option value="">Escolha o destino</option>
            {c.delegaPara.map((x) => <option key={x} value={x}>{contratoDe(x)?.nome ?? x}</option>)}
          </select>
          <input value={tarefa} onChange={(e) => setTarefa(e.target.value)} maxLength={300} placeholder="Tarefa para o destino" aria-label="Tarefa delegada" />
          <button type="button" className="ghost" disabled={!alvo || tarefa.trim().length < 3 || equipe.length >= 3} onClick={() => { setEquipe((q) => [...q, { agente: alvo, pedido: tarefa.trim() }]); setTarefa(""); }}>Adicionar à equipe</button>
          {equipe.length > 0 && <ul className="note">{equipe.map((q, i) => <li key={i}>{contratoDe(q.agente)?.nome}: {q.pedido}</li>)}</ul>}
          <button type="button" className="ask" disabled={!equipe.length || texto.trim().length < 3} onClick={executarTime}>Executar equipe (usa a ordem digitada acima)</button>
        </div>
      )}
      <button type="button" className="ask" onClick={() => onFalar(id)}>Falar com {c.nome}</button>
    </div>
  );
}
