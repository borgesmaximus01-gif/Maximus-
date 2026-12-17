"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { AGENTS } from "@/lib/agents";
import { addTask } from "@/lib/agenda";
import { CURSOS, CURSO_MAP, embaralhar, notaFinal, type Curso } from "@/lib/aula";
import { somaDias } from "@/lib/calc";
import { concluirAula, type State } from "@/lib/store";
import type { ModeId } from "@/lib/security";
import { estilo } from "@/lib/estilo";

const ProfessorAvatar = dynamic(() => import("./ProfessorAvatar"), { ssr: false, loading: () => null });

type Props = {
  state: State;
  onChange: (fn: (s: State) => State) => void;
  onAsk: (mode: ModeId, text: string) => void;
  hojeIso: string;
  /** curso pedido por comando ("comece a aula de sono") */
  cursoInicial?: string;
  speak?: (t: string) => void;
};

const reduzido = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function Aula({ state, onChange, onAsk, hojeIso, cursoInicial, speak }: Props) {
  const [id, setId] = useState<string | null>(cursoInicial && CURSO_MAP[cursoInicial] ? cursoInicial : null);
  useEffect(() => {
    if (cursoInicial && CURSO_MAP[cursoInicial]) setId(cursoInicial);
  }, [cursoInicial]);
  const curso = id ? CURSO_MAP[id] : null;

  if (!curso) {
    return (
      <div className="panel" role="tabpanel">
        <p className="lead">Aulas curtas, ao vivo: o professor fala, o quadro mostra os pontos e você responde antes de seguir. Cada aula leva de 10 a 15 minutos.</p>
        <ul className="ledger cursos">
          {CURSOS.map((c) => {
            const nota = state.aulas[c.id];
            return (
              <li key={c.id}>
                <div className="ledger-head">
                  <strong>{c.titulo}</strong>
                  <small>
                    {AGENTS[c.professor]?.name ?? "Professor"} · {c.minutos} min · {c.passos.length} passos
                  </small>
                  <p>{c.resumo}</p>
                </div>
                <div className="ledger-act">
                  {nota !== undefined && <span className="nota" title="Melhor nota">{nota}%</span>}
                  <button onClick={() => setId(c.id)}>{nota === undefined ? "Entrar na aula" : "Refazer"}</button>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="note">São introduções educativas. Não substituem acompanhamento de médico, nutricionista, educador físico ou consultor financeiro.</p>
      </div>
    );
  }
  return <Lesson key={curso.id} curso={curso} state={state} onChange={onChange} onAsk={onAsk} hojeIso={hojeIso} onExit={() => setId(null)} speak={speak} />;
}

function Lesson({ curso, state, onChange, onAsk, hojeIso, onExit, speak }: { curso: Curso; state: State; onChange: Props["onChange"]; onAsk: Props["onAsk"]; hojeIso: string; onExit: () => void; speak?: (t: string) => void }) {
  const [i, setI] = useState(0);
  const [fala, setFala] = useState(0); // caracteres já "ditos"
  const [ponto, setPonto] = useState(0); // itens do quadro já escritos
  const [resp, setResp] = useState<number | null>(null);
  const [acertos, setAcertos] = useState(0);
  const [fim, setFim] = useState(false);
  const [duvida, setDuvida] = useState("");
  const [agendado, setAgendado] = useState(false);
  const seed = useRef(Math.floor(Math.random() * 1e6) + 1);
  const passo = curso.passos[i];
  const prof = AGENTS[curso.professor]?.name ?? "Professor";
  const opcoes = useMemo(() => embaralhar(passo.pergunta, seed.current + i * 7), [passo, i]);

  // O professor "fala" em tempo real: o texto aparece aos poucos e, depois, os pontos vão ao quadro.
  useEffect(() => {
    setFala(0);
    setPonto(0);
    setResp(null);
    if (speak) speak(passo.fala);
    if (reduzido()) {
      setFala(passo.fala.length);
      setPonto(passo.quadro.length);
      return;
    }
    const t1 = setInterval(() => setFala((f) => Math.min(passo.fala.length, f + 2)), 28);
    return () => clearInterval(t1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, curso.id]);
  useEffect(() => {
    if (fala < passo.fala.length || ponto >= passo.quadro.length) return;
    const t = setTimeout(() => setPonto((p) => p + 1), 900);
    return () => clearTimeout(t);
  }, [fala, ponto, passo]);

  const falou = fala >= passo.fala.length;
  const quadroPronto = ponto >= passo.quadro.length;
  const total = curso.passos.length;
  const nota = notaFinal(acertos, total);

  const terminar = () => {
    onChange((s) => concluirAula(s, curso.id, nota));
    setFim(true);
  };

  if (fim) {
    return (
      <div className="panel aula" role="tabpanel">
        <h3 className="sec first">Fim da aula</h3>
        <p className="big-read">
          Você acertou <b>{acertos}</b> de {total} ({nota}%). {nota >= 80 ? "Domínio sólido. Agora é espaçar as revisões." : nota >= 50 ? "Bom começo. Releia os pontos que errou e refaça em alguns dias." : "Sem problema: errar aqui é parte do aprender. Refaça a aula amanhã."}
        </p>
        <div className="row">
          <button
            className="ask"
            disabled={agendado}
            onClick={() => {
              onChange((s) => [1, 3, 7].reduce((acc, d) => addTask(acc, { texto: `Revisar: ${curso.titulo}`, data: somaDias(hojeIso, d), dur: 15, prio: 2 }), s));
              setAgendado(true);
            }}
          >
            {agendado ? "Revisões agendadas" : "Agendar revisões (1, 3 e 7 dias)"}
          </button>
          <button className="ghost" onClick={() => onAsk(curso.modo, `Acabei a aula "${curso.titulo}" com ${nota}%. Monte um plano curto de prática para eu aplicar isso esta semana.`)}>
            Pedir plano de prática
          </button>
          <button className="ghost" onClick={onExit}>
            Outras aulas
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="panel aula" role="tabpanel">
      <div className="aula-top">
        <button className="ghost" onClick={onExit} aria-label="Sair da aula">
          ‹ Aulas
        </button>
        <div>
          <strong>{curso.titulo}</strong>
          <small>
            Passo {i + 1} de {total}
          </small>
        </div>
        <span className="bar" role="progressbar" aria-valuenow={i} aria-valuemin={0} aria-valuemax={total} aria-label="Progresso da aula">
          <i ref={estilo({ width: `${((i + (resp !== null ? 1 : 0)) / total) * 100}%` })} />
        </span>
      </div>

      <ProfessorAvatar id={curso.professor} nome={prof} falando={!falou} reduzido={reduzido()} />

      <section className="prof" aria-live="polite">
        <header>
          <b>{prof}</b>
          <small>{passo.titulo}</small>
          {!falou && (
            <button className="ghost" onClick={() => { setFala(passo.fala.length); }}>
              Pular
            </button>
          )}
        </header>
        <p>{passo.fala.slice(0, fala)}{!falou && <span className="cursor" aria-hidden="true" />}</p>
      </section>

      <section className="quadro" aria-label="Quadro">
        {ponto === 0 && <p className="note">O professor ainda está falando. Os pontos aparecem aqui.</p>}
        <ul>
          {passo.quadro.slice(0, ponto).map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
        {falou && !quadroPronto && (
          <button className="ghost" onClick={() => setPonto(passo.quadro.length)}>
            Mostrar tudo
          </button>
        )}
      </section>

      {quadroPronto && (
        <section className="pergunta">
          <p>
            <b>{passo.pergunta.texto}</b>
          </p>
          <div role="radiogroup" aria-label="Alternativas">
            {opcoes.opcoes.map((o, k) => {
              const marcada = resp === k;
              const estado = resp === null ? "" : k === opcoes.certa ? "certa" : marcada ? "errada" : "";
              return (
                <button
                  key={o}
                  role="radio"
                  aria-checked={marcada}
                  className={`opcao ${estado}`}
                  disabled={resp !== null}
                  onClick={() => {
                    setResp(k);
                    if (k === opcoes.certa) setAcertos((a) => a + 1);
                  }}
                >
                  {o}
                </button>
              );
            })}
          </div>
          {resp !== null && (
            <div role="status">
              <p className={`feedback ${resp === opcoes.certa ? "ok" : "no"}`}>
                <b>{resp === opcoes.certa ? "Correto. " : "Não foi dessa vez. "}</b>
                {passo.pergunta.porque}
              </p>
              <button className="ask" onClick={() => (i + 1 < total ? setI(i + 1) : terminar())}>
                {i + 1 < total ? "Próximo passo" : "Encerrar aula"}
              </button>
            </div>
          )}
        </section>
      )}

      <form
        className="duvida"
        onSubmit={(e) => {
          e.preventDefault();
          if (!duvida.trim()) return;
          onAsk(curso.modo, `Estou na aula "${curso.titulo}", no passo "${passo.titulo}" (${passo.quadro.join("; ")}). Minha dúvida: ${duvida.trim()}`);
          setDuvida("");
        }}
      >
        <input value={duvida} onChange={(e) => setDuvida(e.target.value)} maxLength={300} placeholder="Levantar a mão: tire uma dúvida com o professor" aria-label="Dúvida para o professor" />
        <button type="submit" disabled={!duvida.trim()}>
          Perguntar
        </button>
      </form>
    </div>
  );
}
