"use client";

import { useEffect, useMemo, useState } from "react";
import { TOPICOS, TOPICO_MAP, agendarSm2, aposResposta, estadoNovo, lerEstados, qualidadeDaSessao, recomendar, salvarEstados, sortear, vencidos, type Estado, type Estados } from "@/lib/pratica";

const SESSAO = 5;

/**
 * Treino adaptativo: exercícios gerados por código (gabarito sempre correto), dificuldade que sobe e desce com os seus
 * acertos e revisão espaçada (SM-2) por tópico. Fica guardado só neste navegador.
 */
export default function Pratica({ hojeIso }: { hojeIso: string }) {
  const [es, setEs] = useState<Estados>({});
  const [carregado, setCarregado] = useState(false);
  const [topico, setTopico] = useState<string | null>(null);
  const [n, setN] = useState(0); // questão atual da sessão (0..SESSAO)
  const [acertos, setAcertos] = useState(0);
  const [marcada, setMarcada] = useState<number | null>(null);
  const [seed, setSeed] = useState(1);
  const [fim, setFim] = useState<{ topico: string; acertos: number; proxima: string } | null>(null);

  useEffect(() => {
    setEs(lerEstados());
    setCarregado(true);
  }, []);
  const atual: Estado = topico ? (es[topico] ?? estadoNovo()) : estadoNovo();
  const q = useMemo(() => (topico ? sortear(topico, atual.nivel, seed) : null), [topico, atual.nivel, seed]);

  if (!carregado) return null;
  const devidos = vencidos(es, hojeIso);
  const sugerido = recomendar(es, hojeIso);

  const comecar = (id: string) => {
    setTopico(id);
    setN(0);
    setAcertos(0);
    setMarcada(null);
    setFim(null);
    setSeed(Math.floor(Math.random() * 1e9) + 1);
  };
  const responder = (k: number) => {
    if (!topico || !q || marcada !== null) return;
    setMarcada(k);
    const ok = k === q.certa;
    if (ok) setAcertos((a) => a + 1);
    setEs((s) => {
      const novo = { ...s, [topico]: aposResposta(s[topico] ?? estadoNovo(), ok) };
      salvarEstados(novo);
      return novo;
    });
  };
  const seguir = () => {
    if (!topico) return;
    if (n + 1 < SESSAO) {
      setN(n + 1);
      setMarcada(null);
      setSeed(Math.floor(Math.random() * 1e9) + 1);
      return;
    }
    const e0 = es[topico] ?? estadoNovo();
    const e1 = agendarSm2(e0, qualidadeDaSessao(acertos, SESSAO), hojeIso);
    const novo = { ...es, [topico]: e1 };
    setEs(novo);
    salvarEstados(novo);
    setFim({ topico, acertos, proxima: e1.proxima });
    setTopico(null);
  };

  if (topico && q) {
    const t = TOPICO_MAP[topico];
    return (
      <section className="pratica" aria-label="Treino">
        <div className="aula-top">
          <button className="ghost" onClick={() => setTopico(null)} aria-label="Sair do treino">
            ‹ Treino
          </button>
          <div>
            <strong>{t.titulo}</strong>
            <small>
              {t.disciplina} · questão {n + 1} de {SESSAO} · nível {atual.nivel} de 3
            </small>
          </div>
        </div>
        <p className="pratica-enun">{q.enunciado}</p>
        <div role="radiogroup" aria-label="Alternativas">
          {q.opcoes.map((o, k) => (
            <button key={o} role="radio" aria-checked={marcada === k} disabled={marcada !== null} className={`opcao ${marcada === null ? "" : k === q.certa ? "certa" : marcada === k ? "errada" : ""}`} onClick={() => responder(k)}>
              {o}
            </button>
          ))}
        </div>
        {marcada !== null && (
          <div role="status">
            <p className={`feedback ${marcada === q.certa ? "ok" : "no"}`}>
              <b>{marcada === q.certa ? "Correto. " : "Não foi dessa vez. "}</b>
              {q.resolucao}
            </p>
            <p className="note">{marcada === q.certa ? (atual.nivel === 3 ? "Nível máximo mantido." : atual.seguidos === 0 && atual.nivel > 1 ? "Subiu de nível." : "Mais um acerto seguido sobe o nível.") : atual.nivel < 3 || atual.total > 0 ? "A dificuldade se ajusta ao seu ritmo." : ""}</p>
            <button className="ask" onClick={seguir}>
              {n + 1 < SESSAO ? "Próxima questão" : "Encerrar treino"}
            </button>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="pratica" aria-label="Treino e revisão">
      <h3 className="sec first">Treino e revisão</h3>
      {fim && (
        <p className="note aula-msg ok" role="status">
          Treino de {TOPICO_MAP[fim.topico].titulo}: {fim.acertos} de {SESSAO}. Próxima revisão em {fim.proxima.split("-").reverse().join("/")}.
        </p>
      )}
      <p className="lead">
        {devidos.length
          ? `Você tem ${devidos.length} ${devidos.length === 1 ? "revisão vencida" : "revisões vencidas"}. Revisar na hora certa é o que fixa o conteúdo.`
          : "Sem revisões vencidas. Treine um tópico: a dificuldade sobe quando você acerta e desce quando erra."}
      </p>
      <div className="row">
        <button className="ask" onClick={() => comecar(sugerido)}>
          {devidos.length ? "Revisar agora" : "Treinar o recomendado"}: {TOPICO_MAP[sugerido].titulo}
        </button>
      </div>
      <ul className="ledger cursos pratica-lista">
        {TOPICOS.map((t) => {
          const e = es[t.id];
          const vence = e?.proxima && e.proxima <= hojeIso;
          return (
            <li key={t.id}>
              <div className="ledger-head">
                <strong>{t.titulo}</strong>
                <small>
                  {t.disciplina} · {e?.total ? `${Math.round((e.certas / e.total) * 100)}% de acerto em ${e.total} questões · nível ${e.nivel}` : "ainda não treinado"}
                  {e?.proxima ? ` · ${vence ? "revisão vencida" : `revisão em ${e.proxima.split("-").reverse().join("/")}`}` : ""}
                </small>
              </div>
              <div className="ledger-act">
                <button onClick={() => comecar(t.id)}>{vence ? "Revisar" : "Treinar"}</button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="note">Os exercícios são gerados por código, com a resposta calculada pela mesma conta. Seu progresso fica só neste navegador.</p>
    </section>
  );
}
