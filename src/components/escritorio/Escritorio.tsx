"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import StageBoundary from "../StageBoundary";
import { AGENTS } from "@/lib/agents";
import { AUXILIAR } from "@/lib/auxiliares";
import { FLUXOS, executarFluxo, lerDiarios, montar, pedidoDoPasso, type EstadoEstacao, type Fluxo } from "@/lib/escritorio";
import { concluirOrdem, cumprirOrdem, inserirOrdem, novaOrdem, ordensDe } from "@/lib/ordens";
import type { Atividade } from "@/lib/operacao";
import type { State } from "@/lib/store";
import css from "./Escritorio.module.css";

// A cena 3D (three.js) só é baixada quando a pessoa pede.
const Cena = dynamic(() => import("./EscritorioCena"), { ssr: false, loading: () => <p className={css.cenaMsg} role="status">Carregando a cena 3D…</p> });

type Props = { state: State; atividades: Record<string, Atividade>; hojeIso: string; onChange: (fn: (s: State) => State) => void; onFalar: (agente: string) => void };
const ROTULO: Record<EstadoEstacao, string> = { trabalhando: "trabalhando", entregou: "entregou", falhou: "falhou", livre: "livre" };
const quando = (ms: number) => new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function suporte3D(): { ok: boolean; aviso?: string } {
  try {
    const c = document.createElement("canvas");
    if (!c.getContext("webgl2") && !c.getContext("webgl")) return { ok: false, aviso: "Este navegador não oferece WebGL. Use o painel 2D abaixo, que mostra os mesmos dados." };
  } catch {
    return { ok: false, aviso: "Não foi possível iniciar o 3D. Use o painel 2D abaixo." };
  }
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return mem && mem <= 2 ? { ok: true, aviso: "Aparelho com pouca memória: o painel 2D é mais leve." } : { ok: true };
}

export default function Escritorio({ state, atividades, hojeIso, onChange, onFalar }: Props) {
  const ordens = ordensDe(state);
  const diarios = useMemo(() => lerDiarios(typeof localStorage === "undefined" ? undefined : localStorage), [ordens.length]);
  const esc = useMemo(() => montar(ordens, atividades, diarios), [ordens, atividades, diarios]);
  const [sel, setSel] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [tres, setTres] = useState<{ aberto: boolean; aviso?: string }>({ aberto: false });
  const est = esc.estacoes.find((e) => e.id === sel) ?? esc.auxiliares.find((e) => e.id === sel);

  const abrir3D = () => {
    const s = suporte3D();
    setTres(s.ok ? { aberto: true, aviso: s.aviso } : { aberto: false, aviso: s.aviso });
  };

  const [tema, setTema] = useState("");
  const [fluxo, setFluxo] = useState<{ id: string; passos: { agente: string; estado: "espera" | "rodando" | "ok" | "erro"; fonte?: string }[]; rodando: boolean } | null>(null);
  const rodar = async (f: Fluxo) => {
    if (tema.trim().length < 3 || fluxo?.rodando) return;
    setFluxo({ id: f.id, rodando: true, passos: f.passos.map((p) => ({ agente: p.agente, estado: "espera" })) });
    const ids: string[] = [];
    const agora = new Date();
    const min = agora.getHours() * 60 + agora.getMinutes();
    const r = await executarFluxo(
      f,
      tema,
      async (agente, pedido) => {
        const o = novaOrdem(agente, `[${f.nome}] ${pedido.split("\n")[0]}`);
        ids.push(o.id);
        onChange((s) => inserirOrdem(s, o));
        try {
          const x = await cumprirOrdem(agente, pedido, state, hojeIso, min, 300);
          onChange((s) => concluirOrdem(s, o.id, { status: "entregue", entrega: x.entrega, fonte: x.fonte, propostas: x.propostas.slice(0, 6) }));
          return { entrega: x.entrega, fonte: x.fonte };
        } catch (e) {
          onChange((s) => concluirOrdem(s, o.id, { status: "falhou" }));
          throw e;
        }
      },
      (i, antes, res) => setFluxo((p) => p && { ...p, passos: p.passos.map((x, k) => (k === i ? { ...x, estado: antes ? "rodando" : res?.ok ? "ok" : "erro", fonte: res?.fonte } : x)) }),
    );
    setFluxo((p) => p && { ...p, rodando: false });
    void r;
  };

  return (
    <section className={css.raiz} aria-label="Escritório dos agentes">
      <h3 className="sec">Escritório</h3>
      <p className="note">Cada mesa é um agente real do MAXIMUS. A cor vem das ordens que você deu a ele neste aparelho; nada é simulado.</p>

      <ul className={css.totais} aria-label="Resumo">
        <li><b>{esc.totais.trabalhando}</b> trabalhando</li>
        <li><b>{esc.totais.entregou}</b> entregaram</li>
        <li><b>{esc.totais.falhou}</b> falharam</li>
        <li><b>{esc.totais.livre}</b> livres</li>
      </ul>
      <ul className={css.fontes} aria-label="Fontes de dados">
        {esc.fontes.map((f) => (
          <li key={f.id} className={css[f.estado]}>
            <i aria-hidden="true" />
            <span><b>{f.nome}</b> · {f.estado === "ativa" ? "com dados" : f.estado === "vazia" ? "vazio" : "não conectado"}<br />{f.detalhe}</span>
          </li>
        ))}
      </ul>

      <div className={css.barra}>
        {!tres.aberto ? (
          <button type="button" className="ask" onClick={abrir3D}>Ver em 3D</button>
        ) : (
          <button type="button" className="ghost" onClick={() => setTres({ aberto: false })}>Fechar o 3D</button>
        )}
        <small className="note">O 3D é opcional e só é carregado quando você pede. O painel 2D abaixo mostra o mesmo.</small>
      </div>
      {tres.aviso && <p className="note" role="status">{tres.aviso}</p>}
      {tres.aberto && (
        <div className={css.cena}>
          <StageBoundary>
            <Cena salas={esc.salas} selecionado={sel} sobre={sobre} onSelect={setSel} onSobre={setSobre} />
          </StageBoundary>
        </div>
      )}

      {est && (
        <div className={css.detalhe} aria-live="polite">
          <p><strong>{est.nome}</strong> <small>{est.sala} · {ROTULO[est.estado]}</small></p>
          <p className="note">{AGENTS[est.id]?.mission ?? AUXILIAR[est.id]?.missao}</p>
          {est.superior && <p className="note">Responde a {AGENTS[est.superior].name}: entrega rascunho, o superior revisa.</p>}
          <p>Ordens: {est.ordens.trabalhando} em andamento, {est.ordens.entregues} entregue(s), {est.ordens.falhas} falha(s).</p>
          {est.ultima && <p>Última: “{est.ultima.pedido}” · {quando(est.ultima.quando)}{est.ultima.fonte ? ` · ${est.ultima.fonte === "ia" ? "modelo de IA" : "motor local"}` : ""}</p>}
          <p>Diário: {est.diario.entradas ? `${est.diario.entradas} registro(s); último: “${est.diario.ultima?.pedido}”` : "sem registros"}</p>
          {est.rotina && <p className="note">Verificação de rotina (motor local): {est.rotina}</p>}
          <button type="button" className="ask" onClick={() => onFalar(est.id)}>Falar com {est.nome}</button>
        </div>
      )}

      {esc.salas.map((s) => (
        <div key={s.area} className={css.sala}>
          <h4>{s.nome}</h4>
          <ul className={css.mesas}>
            {s.estacoes.map((e) => (
              <li key={e.id}>
                <button type="button" className={`${css.mesa} ${css[e.estado]} ${sel === e.id || sobre === e.id ? css.on : ""}`} aria-pressed={sel === e.id} onClick={() => setSel(sel === e.id ? null : e.id)} onMouseEnter={() => setSobre(e.id)} onMouseLeave={() => setSobre(null)}>
                  <b>{e.nome}</b>
                  <small>{ROTULO[e.estado]}{e.ordens.entregues + e.ordens.falhas + e.ordens.trabalhando ? ` · ${e.ordens.entregues + e.ordens.falhas + e.ordens.trabalhando} ordem(ns)` : ""}</small>
                </button>
              </li>
            ))}
          </ul>
          {s.auxiliares.length > 0 && (
            <details className={css.aux}>
              <summary>Auxiliares ({s.auxiliares.length}): rascunho para o superior revisar</summary>
              <ul className={css.mesas}>
                {s.auxiliares.map((e) => (
                  <li key={e.id}>
                    <button type="button" className={`${css.mesa} ${css[e.estado]} ${sel === e.id ? css.on : ""}`} aria-pressed={sel === e.id} onClick={() => setSel(sel === e.id ? null : e.id)}>
                      <b>{e.nome}</b>
                      <small>{AGENTS[e.superior ?? ""]?.name} · diário: {e.diario.entradas}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      ))}
      <p className="note">Os 26 auxiliares existem como agentes com ferramentas e diário próprio (aba Agente); aqui eles aparecem sob o superior. Ordens do Império ainda são dadas só aos 27 principais.</p>

      <h3 className="sec">Fluxos de trabalho</h3>
      <p className="note">Cada passo vira uma ordem real para o agente, em sequência; a saída de um entra no próximo como dado. Sem modelo de IA configurado, cada agente entrega com o motor local. Honor revisa com o mesmo modelo dos demais.</p>
      <form className={css.form} onSubmit={(e) => e.preventDefault()}>
        <input value={tema} onChange={(e) => setTema(e.target.value)} placeholder="Tema (ex.: planilhas de orçamento para MEI)" aria-label="Tema do fluxo" maxLength={120} />
      </form>
      {FLUXOS.map((f) => {
        const ativo = fluxo?.id === f.id ? fluxo : null;
        return (
          <div key={f.id} className={css.fluxo}>
            <strong>{f.nome}</strong>
            <p className="note">{f.descricao}</p>
            <ol className={css.passos}>
              {f.passos.map((p, i) => {
                const st = ativo?.passos[i]?.estado;
                return (
                  <li key={i} className={st === "rodando" ? css.atual : st === "ok" ? css.feito : st === "erro" ? css.erro : ""} title={pedidoDoPasso(p, tema || "…")}>
                    {AGENTS[p.agente].name}{st === "rodando" ? " · trabalhando…" : st === "ok" ? ` · entregue (${ativo?.passos[i].fonte === "ia" ? "IA" : "motor local"})` : st === "erro" ? " · falhou, fluxo interrompido" : ""}
                  </li>
                );
              })}
            </ol>
            <button type="button" className="ask" disabled={tema.trim().length < 3 || !!fluxo?.rodando} onClick={() => void rodar(f)}>
              {ativo?.rodando ? "Executando…" : "Executar fluxo"}
            </button>
          </div>
        );
      })}
    </section>
  );
}
