"use client";

import { useMemo, useRef, useState } from "react";
import { embaralhar, type Curso } from "@/lib/aula";
import { perguntasDoCurso, sinteseDoCurso } from "@/lib/aula/fases";
import Markdown from "./Markdown";

const Linha = ({ t, md }: { t: string; md: boolean }) => (md ? <Markdown text={t} /> : <>{t}</>);

type Props = { curso: Curso; onFim: (acertos: number, total: number) => void };

/** Fase de avaliação: síntese do que foi ensinado e, só depois, as perguntas, uma por vez. */
export default function AulaAvaliacao({ curso, onFim }: Props) {
  const md = Boolean(curso.geradoPorIA);
  const perguntas = useMemo(() => perguntasDoCurso(curso), [curso]);
  const sintese = useMemo(() => sinteseDoCurso(curso), [curso]);
  const seed = useRef(Math.floor(Math.random() * 1e6) + 1);
  const [comecou, setComecou] = useState(false);
  const [q, setQ] = useState(0);
  const [resp, setResp] = useState<number | null>(null);
  const [acertos, setAcertos] = useState(0);

  if (!comecou) {
    return (
      <div className="panel aula" role="tabpanel">
        <h3 className="sec first">Síntese da aula</h3>
        <p className="note">A exposição terminou. Revise o que foi ensinado; as {perguntas.length} pergunta(s) vêm a seguir.</p>
        <ol>
          {sintese.map((s) => (
            <li key={s.passo}>
              <b>{s.titulo}</b>
              <ul>
                {s.pontos.map((p) => (
                  <li key={p.texto} className={p.formula ? "formula" : ""}><Linha t={p.texto} md={md} /></li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <button className="ask" onClick={() => setComecou(true)}>Começar as perguntas</button>
      </div>
    );
  }

  const item = perguntas[q];
  const o = embaralhar(item.pergunta, seed.current + item.passo * 7);
  const ultima = q + 1 >= perguntas.length;
  return (
    <div className="panel aula" role="tabpanel">
      <h3 className="sec first">Pergunta {q + 1} de {perguntas.length} <small>({item.titulo})</small></h3>
      <section className="pergunta">
        <div><b><Linha t={item.pergunta.texto} md={md} /></b></div>
        <div role="radiogroup" aria-label="Alternativas">
          {o.opcoes.map((op, k) => (
            <button
              key={op}
              role="radio"
              aria-checked={resp === k}
              className={`opcao ${resp === null ? "" : k === o.certa ? "certa" : resp === k ? "errada" : ""}`}
              disabled={resp !== null}
              onClick={() => {
                setResp(k);
                if (k === o.certa) setAcertos((a) => a + 1);
              }}
            >
              <Linha t={op} md={md} />
            </button>
          ))}
        </div>
        {resp !== null && (
          <div role="status">
            <div className={`feedback ${resp === o.certa ? "ok" : "no"}`}>
              <b>{resp === o.certa ? "Correto. " : "Não foi dessa vez. "}</b>
              <Linha t={item.pergunta.porque} md={md} />
              {curso.geradoPorIA && item.pergunta.verificado === false && <small> Gabarito não conferido por uma segunda leitura.</small>}
            </div>
            <button
              className="ask"
              onClick={() => {
                if (ultima) onFim(acertos, perguntas.length);
                else {
                  setQ(q + 1);
                  setResp(null);
                }
              }}
            >
              {ultima ? "Encerrar aula" : "Próxima pergunta"}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
