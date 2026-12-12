"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AGENTS } from "@/lib/agents";
import { addTask } from "@/lib/agenda";
import { CURSOS, CURSO_MAP, conferirCompletar, dicaCompletar, embaralhar, notaFinal, type Curso } from "@/lib/aula";
import { somaDias } from "@/lib/calc";
import { concluirAula, type State } from "@/lib/store";
import type { ModeId } from "@/lib/security";
import { estilo } from "@/lib/estilo";
import { montarAula, type AulaPronta } from "@/lib/aulaLivre";
import { PALCO_VAZIO, definirPalco, limparPalco } from "@/lib/aulaPalco";

type Props = {
  state: State;
  onChange: (fn: (s: State) => State) => void;
  onAsk: (mode: ModeId, text: string) => void;
  hojeIso: string;
  /** curso pedido por comando ("comece a aula de sono") */
  cursoInicial?: string;
  /** tema livre pedido por comando ("me ensina sobre buracos negros"): a aula é montada na hora */
  temaInicial?: string;
  speak?: (t: string) => void;
};

const reduzido = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function Aula({ state, onChange, onAsk, hojeIso, cursoInicial, temaInicial, speak }: Props) {
  const [id, setId] = useState<string | null>(cursoInicial && CURSO_MAP[cursoInicial] ? cursoInicial : null);
  useEffect(() => {
    if (cursoInicial && CURSO_MAP[cursoInicial]) setId(cursoInicial);
  }, [cursoInicial]);
  const [tema, setTema] = useState("");
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState("");
  const [livre, setLivre] = useState<AulaPronta | null>(null);
  const cancelar = useRef<AbortController | null>(null);
  useEffect(() => () => cancelar.current?.abort(), []);
  const curso = livre ? livre.curso : id ? CURSO_MAP[id] : null;
  // sala vazia (quadro convidando a digitar um tema) enquanto nenhuma aula está aberta
  useEffect(() => {
    if (!curso) definirPalco({ ...PALCO_VAZIO });
  }, [curso]);

  const gerar = async (t: string = tema) => {
    setErro("");
    setGerando(true);
    definirPalco({ ...PALCO_VAZIO, titulo: t.trim().slice(0, 80) || PALCO_VAZIO.titulo, linhas: ["O professor está preparando a aula…"], falando: false });
    const ctrl = new AbortController();
    cancelar.current = ctrl;
    try {
      setLivre(await montarAula(t, ctrl.signal));
    } catch (e) {
      setErro(ctrl.signal.aborted ? "" : (e as Error).message || "Não consegui montar a aula.");
      definirPalco({ ...PALCO_VAZIO });
    } finally {
      setGerando(false);
    }
  };

  const feito = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!temaInicial || feito.current === temaInicial) return;
    feito.current = temaInicial;
    setTema(temaInicial);
    void gerar(temaInicial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [temaInicial]);

  if (!curso) {
    return (
      <div className="panel" role="tabpanel">
        <p className="lead">Diga o tema e o professor monta a aula: ele fala, escreve no quadro da sala 3D e pergunta antes de seguir. Serve para qualquer assunto.</p>
        <form
          className="linha-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!gerando && tema.trim().length >= 2) void gerar();
          }}
        >
          <input value={tema} onChange={(e) => setTema(e.target.value)} maxLength={120} placeholder="Ex.: fotossíntese, Revolução Francesa, juros compostos…" aria-label="Tema da aula" disabled={gerando} />
          <button type="submit" className="ask" disabled={gerando || tema.trim().length < 2}>
            {gerando ? "Preparando a aula…" : "Montar a aula"}
          </button>
        </form>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <h3 className="sec">Aulas prontas</h3>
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
  return <Lesson key={curso.id} curso={curso} origem={livre ? livre.origem : "pronta"} aviso={livre?.aviso} state={state} onChange={onChange} onAsk={onAsk} hojeIso={hojeIso} onExit={() => { setId(null); setLivre(null); }} speak={speak} />;
}

function Lesson({ curso, origem, aviso, state, onChange, onAsk, hojeIso, onExit, speak }: { curso: Curso; origem: "ia" | "wikipedia" | "pronta"; aviso?: string; state: State; onChange: Props["onChange"]; onAsk: Props["onAsk"]; hojeIso: string; onExit: () => void; speak?: (t: string) => void }) {
  const [i, setI] = useState(0);
  const [fala, setFala] = useState(0); // caracteres já "ditos"
  const [ponto, setPonto] = useState(0); // itens do quadro já escritos
  const [resp, setResp] = useState<number | null>(null);
  const [digitado, setDigitado] = useState("");
  const [dica, setDica] = useState(false);
  const [resultado, setResultado] = useState<"certa" | "errada" | null>(null);
  const [acertos, setAcertos] = useState(0);
  const [fim, setFim] = useState(false);
  const [duvida, setDuvida] = useState("");
  const [agendado, setAgendado] = useState(false);
  const seed = useRef(Math.floor(Math.random() * 1e6) + 1);
  const passo = curso.passos[i];
  const prof = AGENTS[curso.professor]?.name ?? "Professor";
  const tipo = passo.pergunta.tipo ?? "escolha";
  const opcoes = useMemo(() => (tipo === "escolha" ? embaralhar(passo.pergunta, seed.current + i * 7) : { opcoes: passo.pergunta.opcoes, certa: passo.pergunta.certa }), [passo, i, tipo]);
  const quadroLinhas = useMemo(() => [...passo.quadro, ...(passo.exemplo ? [`Exemplo: ${passo.exemplo}`] : [])], [passo]);

  // O professor "fala" em tempo real: o texto aparece aos poucos e, depois, os pontos vão ao quadro.
  useEffect(() => {
    setFala(0);
    setPonto(0);
    setResp(null);
    setDigitado("");
    setDica(false);
    setResultado(null);
    if (speak) speak(passo.fala);
    if (reduzido()) {
      setFala(passo.fala.length);
      setPonto(quadroLinhas.length);
      return;
    }
    const t1 = setInterval(() => setFala((f) => Math.min(passo.fala.length, f + 2)), 28);
    return () => clearInterval(t1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, curso.id]);
  useEffect(() => {
    if (fala < passo.fala.length || ponto >= quadroLinhas.length) return;
    const t = setTimeout(() => setPonto((p) => p + 1), 900);
    return () => clearTimeout(t);
  }, [fala, ponto, passo, quadroLinhas]);

  const falou = fala >= passo.fala.length;
  const quadroPronto = ponto >= quadroLinhas.length;
  // a sala 3D mostra o mesmo passo: título e pontos no quadro, professor falando enquanto a fala aparece
  useEffect(() => {
    definirPalco({ ativo: true, titulo: passo.titulo, linhas: quadroLinhas.slice(0, ponto), esquema: quadroPronto ? passo.esquema ?? [] : [], falando: !falou && !fim, passo: i, total: curso.passos.length });
  }, [passo, quadroLinhas, quadroPronto, ponto, falou, fim, i, curso.passos.length]);
  useEffect(() => () => limparPalco(), []);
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
        {curso.revisao && curso.revisao.length > 0 && (
          <section className="quadro" aria-label="Para levar da aula">
            <h4>Para levar</h4>
            <ul>
              {curso.revisao.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </section>
        )}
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
          <i ref={estilo({ width: `${((i + (resultado ? 1 : 0)) / total) * 100}%` })} />
        </span>
      </div>

      {origem !== "pronta" && (
        <p className="note">
          {origem === "ia" ? "Aula escrita pela sua IA a partir do tema. Confira fatos importantes em outra fonte." : "Aula montada a partir do verbete da Wikipédia, sem IA: o professor lê o texto e as perguntas são de completar."}
          {aviso ? ` ${aviso}` : ""}
        </p>
      )}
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
          {quadroLinhas.slice(0, ponto).map((q) => (
            <li key={q}>{q}</li>
          ))}
        </ul>
        {quadroPronto && passo.esquema && passo.esquema.length > 1 && (
          <p className="esquema" aria-label={`Esquema: ${passo.esquema.join(", depois ")}`}>
            {passo.esquema.map((e, k) => (
              <span key={e}>
                {k > 0 && <i aria-hidden="true"> → </i>}
                <b>{e}</b>
              </span>
            ))}
          </p>
        )}
        {falou && !quadroPronto && (
          <button className="ghost" onClick={() => setPonto(quadroLinhas.length)}>
            Mostrar tudo
          </button>
        )}
      </section>

      {quadroPronto && (
        <section className="pergunta">
          <p>
            <small className="tipo-pergunta">{tipo === "completar" ? "Complete" : tipo === "vf" ? "Verdadeiro ou falso" : "Escolha a certa"}</small>
            <br />
            <b>{passo.pergunta.texto}</b>
          </p>
          {tipo === "completar" ? (
            <form
              className="linha-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (resultado || !digitado.trim()) return;
                const ok = conferirCompletar(passo.pergunta, digitado);
                setResultado(ok ? "certa" : "errada");
                if (ok) setAcertos((a) => a + 1);
              }}
            >
              <input value={digitado} onChange={(e) => setDigitado(e.target.value)} maxLength={60} disabled={resultado !== null} aria-label="Sua resposta para completar" placeholder="Digite a palavra que falta" autoComplete="off" />
              <button type="submit" className="ask" disabled={resultado !== null || !digitado.trim()}>
                Conferir
              </button>
              {resultado === null && (
                <button type="button" className="ghost" onClick={() => setDica(true)}>
                  Dica
                </button>
              )}
            </form>
          ) : (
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
                      const ok = k === opcoes.certa;
                      setResultado(ok ? "certa" : "errada");
                      if (ok) setAcertos((a) => a + 1);
                    }}
                  >
                    {o}
                  </button>
                );
              })}
            </div>
          )}
          {dica && resultado === null && <p className="note" role="status">Dica: {dicaCompletar(passo.pergunta)}</p>}
          {resultado !== null && (
            <div role="status">
              <p className={`feedback ${resultado === "certa" ? "ok" : "no"}`}>
                <b>{resultado === "certa" ? "Correto. " : "Não foi dessa vez. "}</b>
                {resultado === "errada" && tipo === "completar" ? `A palavra era “${passo.pergunta.resposta}”. ` : ""}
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
