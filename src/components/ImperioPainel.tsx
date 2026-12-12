"use client";

import { useState } from "react";
import Markdown from "./Markdown";
import Escritorio from "./escritorio/Escritorio";
import { AGENTS } from "@/lib/agents";
import { addTask } from "@/lib/agenda";
import { somaDias } from "@/lib/calc";
import { ANDARES, agentesDoAndar, aplicar, autonomiaDe, descreverProposta, dispensadosDe, dispensar, logDe, registrar, setAutonomia, type Operacao, type Relatorio } from "@/lib/operacao";
import { concluirOrdem, cumprirOrdem, inserirOrdem, novaOrdem, ordensDe, removerOrdem, type Ordem } from "@/lib/ordens";
import { ponte, usePonte } from "@/lib/ponte";
import type { State } from "@/lib/store";

type Props = {
  state: State;
  op: Operacao;
  hojeIso: string;
  onChange: (fn: (s: State) => State) => void;
  onFalar: (agente: string) => void;
  onAbrirFabrica?: () => void;
};

const ROTULO = { trabalhando: "trabalhando", relatando: "com relatório", aguardando: "disponível" } as const;
const hora = (ms: number) => new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function ImperioPainel({ state, op, hojeIso, onChange, onFalar, onAbrirFabrica }: Props) {
  const { selecionado, sobre } = usePonte();
  const [aviso, setAviso] = useState<string | null>(null);
  const disp = new Set(dispensadosDe(state));
  const visiveis = op.relatorios.filter((r) => !disp.has(r.id));
  const decisoes = visiveis.filter((r) => r.proposta);
  const relatos = visiveis.filter((r) => !r.proposta);
  const autonomia = autonomiaDe(state);
  const log = logDe(state);
  const foco = sobre ?? selecionado;
  const ag = foco ? AGENTS[foco] : null;
  const atv = foco ? op.atividades[foco] : null;

  const aprovar = (r: Relatorio) =>
    onChange((s) => registrar(dispensar(aplicar(s, r.proposta!), r.id), `Você aprovou (${AGENTS[r.agente]?.name ?? r.agente}): ${descreverProposta(r.proposta!, s)}`));

  const adotar = (meta: string, nome: string, passos: string[]) =>
    onChange((s) => {
      let n = s;
      passos.slice(0, 2).forEach((p, i) => (n = addTask(n, { texto: `${nome}: ${p}`.slice(0, 90), data: somaDias(hojeIso, i + 1), dur: 30 })));
      return registrar(n, `Plano “${nome}” adotado para “${meta}”: 2 passos agendados.`);
    });

  const ordens = ordensDe(state);
  const [quem, setQuem] = useState("prime");
  const [pedido, setPedido] = useState("");
  const alvo = foco && AGENTS[foco] ? foco : quem;

  const executar = async (agente: string, texto: string, ordemId: string) => {
    const agora = new Date();
    const r = await cumprirOrdem(agente, texto, state, hojeIso, agora.getHours() * 60 + agora.getMinutes());
    onChange((s) => registrar(concluirOrdem(s, ordemId, { status: "entregue", ...r }), `${AGENTS[agente]?.name ?? agente} entregou: ${texto}`.slice(0, 200)));
  };

  const ordenar = (agente: string, texto: string) => {
    const t = texto.trim();
    if (t.length < 3) return;
    const ordem = novaOrdem(agente, t);
    onChange((s) => inserirOrdem(s, ordem));
    setPedido("");
    void executar(agente, t, ordem.id);
  };

  const aplicarOrdem = (o: Ordem) =>
    onChange((s) => {
      let n = s;
      for (const p of o.propostas ?? []) n = aplicar(n, p);
      return registrar(concluirOrdem(n, o.id, { aplicada: true }), `Entrega de ${AGENTS[o.agente]?.name ?? o.agente} aplicada na agenda (${o.propostas?.length ?? 0} item(ns)).`);
    });

  const pedirAvisos = async () => {
    if (!("Notification" in window)) return setAviso("Este navegador não mostra avisos.");
    const r = await Notification.requestPermission();
    setAviso(r === "granted" ? "Avisos ativados: os agentes avisam quando houver decisão para você." : "Avisos não autorizados. Você pode mudar isso nas permissões do site.");
  };

  return (
    <div className="panel imperio" role="tabpanel">
      <section className="imp-resumo">
        <h3 className="sec">Relatório do Max</h3>
        <p>{op.resumo}</p>
      </section>

      {onAbrirFabrica && (
        <section className="imp-fabrica">
          <h3 className="sec">Fábrica</h3>
          <p>Vídeo e legendas, e-book em EPUB, curso, calendário de marketing e funil de vendas, com Solis, Colosso, Royal e Courage. Funciona sem IA e fica melhor com o Conselho ligado.</p>
          <button type="button" className="ask" onClick={onAbrirFabrica}>
            Abrir a Fábrica
          </button>
        </section>
      )}

      <Escritorio state={state} atividades={op.atividades} hojeIso={hojeIso} onChange={onChange} onFalar={onFalar} />

      <section className="imp-ordem">
        <h3 className="sec">Dar uma ordem</h3>
        <form
          className="linha-form"
          onSubmit={(e) => {
            e.preventDefault();
            ordenar(alvo, pedido);
          }}
        >
          <select value={alvo} onChange={(e) => (foco ? ponte.selecionar(e.target.value) : setQuem(e.target.value))} aria-label="Agente">
            {Object.entries(AGENTS).map(([id, a]) => (
              <option key={id} value={id}>
                {a.name} · {a.area}
              </option>
            ))}
          </select>
          <input value={pedido} onChange={(e) => setPedido(e.target.value)} maxLength={300} placeholder="Ex.: organize meu dia, monte meu treino da semana, plano para passar no concurso" aria-label="Ordem" />
          <button className="ask" disabled={pedido.trim().length < 3}>
            Dar ordem
          </button>
        </form>
        <p className="note">O agente trabalha na hora e entrega o resultado pronto. O que mexe na agenda só entra quando você toca em Aplicar.</p>
        {ordens.length > 0 && (
          <ul className="ledger imp-lista imp-entregas">
            {ordens.slice(0, 8).map((o) => {
              const parada = o.status === "trabalhando" && Date.now() - o.criada > 90_000;
              return (
                <li key={o.id} className={o.status}>
                  <div className="ledger-head">
                    <strong>{o.pedido}</strong>
                    <small>
                      {AGENTS[o.agente]?.name ?? o.agente} · {o.status === "trabalhando" ? (parada ? "interrompida" : "trabalhando…") : o.status === "entregue" ? (o.aplicada ? "aplicada" : o.fonte === "ia" ? "entregue (IA)" : "entregue") : "falhou"}
                    </small>
                    {o.entrega && (
                      <details open={!o.aplicada}>
                        <summary>Entrega</summary>
                        <Markdown text={o.entrega} />
                      </details>
                    )}
                  </div>
                  <div className="ledger-act">
                    {o.status === "entregue" && !o.aplicada && (o.propostas?.length ?? 0) > 0 && (
                      <button className="ask" onClick={() => aplicarOrdem(o)}>
                        Aplicar ({o.propostas!.length})
                      </button>
                    )}
                    {parada && (
                      <button className="ghost" onClick={() => void executar(o.agente, o.pedido, o.id)}>
                        Refazer
                      </button>
                    )}
                    <button className="ghost" onClick={() => onChange((s) => removerOrdem(s, o.id))}>
                      Remover
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="imp-autonomia">
        <div className="seg-btns" role="radiogroup" aria-label="Autonomia dos agentes">
          <button role="radio" aria-checked={autonomia === "sugerir"} className={autonomia === "sugerir" ? "on" : ""} onClick={() => onChange((s) => setAutonomia(s, "sugerir"))}>
            Só sugerir
          </button>
          <button role="radio" aria-checked={autonomia === "agir"} className={autonomia === "agir" ? "on" : ""} onClick={() => onChange((s) => setAutonomia(s, "agir"))}>
            Agir no que é pequeno
          </button>
        </div>
        <p className="note">
          {autonomia === "agir"
            ? "Os agentes remarcam sozinhos conflitos e atrasos (sempre com aviso e Desfazer). Criar coisas novas continua pedindo a sua aprovação."
            : "Os agentes analisam e propõem; nada muda sem você aprovar."}
        </p>
        <button className="ghost" onClick={() => void pedirAvisos()}>
          Avisar no navegador
        </button>
        {aviso && <p className="note" role="status">{aviso}</p>}
      </section>

      <section>
        <h3 className="sec">Decisões para você {decisoes.length > 0 && <small>{decisoes.length}</small>}</h3>
        {decisoes.length === 0 ? (
          <p className="empty">Nenhuma decisão pendente.</p>
        ) : (
          <ul className="ledger imp-lista">
            {decisoes.map((r) => (
              <li key={r.id}>
                <div className="ledger-head">
                  <strong>{r.titulo}</strong>
                  <small>{AGENTS[r.agente]?.name ?? r.agente}</small>
                  <p>{r.texto}</p>
                </div>
                <div className="ledger-act">
                  <button className="ask" onClick={() => aprovar(r)}>
                    Aprovar
                  </button>
                  <button className="ghost" onClick={() => onChange((s) => dispensar(s, r.id))}>
                    Dispensar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {op.planos.length > 0 && (
        <section>
          <h3 className="sec">Planos do Invictus</h3>
          {op.planos.map((m) => (
            <details key={m.meta} className="imp-plano">
              <summary>
                <b>{m.meta}</b>
                <small>Recomendo: {m.planos[m.recomendado].nome}</small>
              </summary>
              <p className="note">{m.porque}</p>
              <ol>
                {m.planos.map((p, i) => (
                  <li key={p.nome} className={i === m.recomendado ? "rec" : ""}>
                    <strong>{p.nome}</strong> <small>{p.ritmo}</small>
                    <ul>
                      {p.passos.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                    <p className="note">Risco: {p.risco}</p>
                    <button className="ghost" onClick={() => adotar(m.meta, p.nome, p.passos)}>
                      Adotar este plano
                    </button>
                  </li>
                ))}
              </ol>
            </details>
          ))}
        </section>
      )}

      <section>
        <h3 className="sec">Relatórios</h3>
        <ul className="ledger imp-lista">
          {relatos.map((r) => (
            <li key={r.id} className={r.nivel === "alerta" ? "alerta" : ""}>
              <div className="ledger-head">
                <strong>{r.titulo}</strong>
                <small>{AGENTS[r.agente]?.name ?? r.agente}</small>
                <p>{r.texto}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <Mundo />

      <section>
        <h3 className="sec">A equipe</h3>
        {ag && atv && foco && (
          <div className="imp-foco" aria-live="polite">
            <strong>{ag.name}</strong> <small>{ag.area}</small>
            <p>{atv.tarefa}</p>
            <p className="note">{ag.mission}</p>
            <button className="ask" onClick={() => onFalar(foco)}>
              Falar com {ag.name}
            </button>
          </div>
        )}
        <p className="note">Passe o mouse ou toque nos agentes da torre, ou escolha abaixo.</p>
        {[...ANDARES].reverse().map((a) => (
          <div key={a.area} className="imp-andar">
            <h4>{a.nome}</h4>
            <ul>
              {agentesDoAndar(a.area).map((id) => {
                const x = op.atividades[id];
                return (
                  <li key={id}>
                    <button className={`imp-ag ${x?.status ?? "aguardando"} ${foco === id ? "on" : ""}`} aria-pressed={selecionado === id} onClick={() => ponte.selecionar(selecionado === id ? null : id)}>
                      <i aria-hidden="true" />
                      <b>{AGENTS[id].name}</b>
                      <span>{x?.tarefa}</span>
                      <small className="sr">{ROTULO[x?.status ?? "aguardando"]}</small>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>

      {log.length > 0 && (
        <section>
          <h3 className="sec">Registro</h3>
          <ul className="imp-log">
            {log.slice(0, 12).map((l) => (
              <li key={l.quando + l.texto}>
                <small>{hora(l.quando)}</small> {l.texto}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

type Manchete = { titulo: string; link: string; data?: string; resumo?: string; fonte: string };

/** Knight traz manchetes de fontes de linhas diferentes, sob pedido. Ler mais de uma antes de concluir. */
function Mundo() {
  const [estado, setEstado] = useState<"parado" | "buscando" | "pronto" | "erro">("parado");
  const [itens, setItens] = useState<Manchete[]>([]);
  const [falhas, setFalhas] = useState<string[]>([]);
  const buscar = async () => {
    setEstado("buscando");
    try {
      const r = await fetch("/api/noticias?fonte=todas", { headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as { manchetes?: Manchete[]; falhas?: string[] };
      setItens(Array.isArray(j.manchetes) ? j.manchetes.slice(0, 24) : []);
      setFalhas(Array.isArray(j.falhas) ? j.falhas.slice(0, 8) : []);
      setEstado("pronto");
    } catch {
      setEstado("erro");
    }
  };
  return (
    <section className="mundo">
      <h3 className="sec">O mundo hoje, por Knight</h3>
      <p className="note">Fontes de linhas editoriais diferentes, lado a lado. Manchete não é prova: abra a matéria, compare e separe fato de opinião.</p>
      <button className="ghost" onClick={() => void buscar()} disabled={estado === "buscando"}>
        {estado === "buscando" ? "Buscando manchetes…" : estado === "pronto" ? "Atualizar manchetes" : "Buscar manchetes"}
      </button>
      {estado === "erro" && <p className="note erro">Não consegui buscar as notícias agora. Tente de novo em instantes.</p>}
      {falhas.length > 0 && <p className="note">Sem resposta agora: {falhas.join(", ")}.</p>}
      {itens.length > 0 && (
        <ul className="ia-list">
          {itens.map((m) => (
            <li key={m.link}>
              <a href={m.link} target="_blank" rel="noopener noreferrer">
                <strong>{m.titulo}</strong>
                <small>
                  {m.fonte}
                  {m.data ? `, ${new Date(m.data).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : ""}
                </small>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
