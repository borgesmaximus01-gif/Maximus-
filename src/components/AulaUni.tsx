"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DISCIPLINAS, NIVEIS, type AulaVerificada } from "@/lib/aulaUni";
import { cabecalhosIA, temIA } from "@/lib/conselho";
import type { ModeId } from "@/lib/security";
import Markdown from "./Markdown";
import { estilo } from "@/lib/estilo";

const LS = "maximus.aulauni.v1";
const reduzido = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Quebra a fala em frases curtas: o navegador lê melhor e a pausa fica natural. */
const frases = (t: string) => t.match(/[^.!?…]+[.!?…]*\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [t];

/** Voz do professor: a melhor voz em português que o aparelho tiver (vozes "Natural"/"Google" soam melhor), em fila de frases. */
function useVozProfessor() {
  const [falando, setFalando] = useState(false);
  const [feminina, setFeminina] = useState(false);
  const fila = useRef(0);
  const parar = useCallback(() => {
    fila.current++;
    window.speechSynthesis?.cancel();
    setFalando(false);
  }, []);
  useEffect(() => parar, [parar]);
  const falar = useCallback(
    (texto: string, fim?: () => void) => {
      const s = typeof window !== "undefined" ? window.speechSynthesis : undefined;
      if (!s) return false;
      s.cancel();
      const id = ++fila.current;
      const vozes = s.getVoices().filter((v) => v.lang.toLowerCase().startsWith("pt"));
      const nota = (v: SpeechSynthesisVoice) => (/natural|neural|online/i.test(v.name) ? 3 : 0) + (/google|microsoft|luciana|felipe|francisca|antonio|thalita|daniel/i.test(v.name) ? 1 : 0) + (v.lang === "pt-BR" ? 1 : 0);
      const fem = (v: SpeechSynthesisVoice) => /francisca|luciana|thalita|female|feminina|maria|vit[oó]ria/i.test(v.name);
      const ordenadas = [...vozes].sort((a, b) => nota(b) - nota(a));
      const escolhida = ordenadas.find((v) => (feminina ? fem(v) : !fem(v))) ?? ordenadas[0];
      const partes = frases(texto);
      setFalando(true);
      partes.forEach((p, i) => {
        const u = new SpeechSynthesisUtterance(p);
        u.lang = "pt-BR";
        u.rate = 0.98;
        if (escolhida) u.voice = escolhida;
        u.onend = () => {
          if (id !== fila.current) return;
          if (i === partes.length - 1) {
            setFalando(false);
            fim?.();
          }
        };
        u.onerror = () => {
          if (id === fila.current) setFalando(false);
        };
        s.speak(u);
      });
      return true;
    },
    [feminina],
  );
  return { falando, falar, parar, feminina, setFeminina };
}

type Props = { onAsk: (mode: ModeId, text: string) => void };

export default function AulaUni({ onAsk }: Props) {
  const [tema, setTema] = useState("");
  const [disc, setDisc] = useState<(typeof DISCIPLINAS)[number]>("Matemática");
  const [nivel, setNivel] = useState<(typeof NIVEIS)[number]>("graduação (início)");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [aula, setAula] = useState<AulaVerificada | null>(null);
  const [meta, setMeta] = useState<{ modelo: string; revisor: string | null } | null>(null);
  const [i, setI] = useState(0);
  const [linhas, setLinhas] = useState(0);
  const [resp, setResp] = useState<Record<number, number>>({});
  const [exemplo, setExemplo] = useState(false);
  const voz = useVozProfessor();
  const ia = typeof window !== "undefined" && temIA();

  useEffect(() => {
    try {
      const salvo = JSON.parse(localStorage.getItem(LS) ?? "null") as { aula: AulaVerificada; meta: { modelo: string; revisor: string | null } } | null;
      if (salvo?.aula?.secoes?.length) {
        setAula(salvo.aula);
        setMeta(salvo.meta);
      }
    } catch {
      /* sem aula salva */
    }
  }, []);

  const secao = aula && i < aula.secoes.length ? aula.secoes[i] : null;
  // As linhas do quadro vão sendo escritas enquanto o professor fala.
  useEffect(() => {
    setLinhas(0);
    setExemplo(false);
    if (!secao) return;
    if (reduzido()) return setLinhas(secao.quadro.length);
    const t = setInterval(() => setLinhas((n) => (n >= secao.quadro.length ? n : n + 1)), 1400);
    return () => clearInterval(t);
  }, [secao]);

  async function gerar(e: React.FormEvent) {
    e.preventDefault();
    if (carregando || tema.trim().length < 3) return;
    setCarregando(true);
    setErro("");
    voz.parar();
    try {
      const r = await fetch("/api/aula", { method: "POST", headers: { "Content-Type": "application/json", ...cabecalhosIA() }, body: JSON.stringify({ tema: tema.trim(), disciplina: disc, nivel }), credentials: "same-origin" });
      const j = (await r.json()) as { aula?: AulaVerificada; modelo?: string; revisor?: string | null; error?: string };
      if (!r.ok || !j.aula) throw new Error(j.error ?? "Não consegui gerar a aula.");
      const m = { modelo: j.modelo ?? "", revisor: j.revisor ?? null };
      setAula(j.aula);
      setMeta(m);
      setI(0);
      setResp({});
      try {
        localStorage.setItem(LS, JSON.stringify({ aula: j.aula, meta: m }));
      } catch {
        /* sem espaço: a aula continua na tela */
      }
    } catch (x) {
      setErro(x instanceof Error ? x.message : "Não consegui gerar a aula.");
    } finally {
      setCarregando(false);
    }
  }

  if (!aula) {
    return (
      <form className="aulauni-form" onSubmit={gerar}>
        <p className="lead">Aula livre, nível de faculdade: diga o tema e o professor monta a aula (definição, dedução, exemplo resolvido, erros comuns) com exercícios cujo gabarito é conferido por uma segunda leitura.</p>
        <label>
          Tema
          <input value={tema} onChange={(e) => setTema(e.target.value)} maxLength={200} placeholder="Ex.: Teorema fundamental do cálculo; Segunda lei da termodinâmica; Contrato de compra e venda" />
        </label>
        <div className="aulauni-linha">
          <label>
            Disciplina
            <select value={disc} onChange={(e) => setDisc(e.target.value as typeof disc)}>
              {DISCIPLINAS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label>
            Nível
            <select value={nivel} onChange={(e) => setNivel(e.target.value as typeof nivel)}>
              {NIVEIS.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        <button type="submit" className="ask" disabled={carregando || tema.trim().length < 3}>
          {carregando ? "O professor está preparando a aula…" : "Começar a aula"}
        </button>
        {carregando && <p className="note" role="status">Escrevendo a aula e conferindo os exercícios. Costuma levar de 30 segundos a 2 minutos.</p>}
        {erro && <p className="note erro" role="alert">{erro}</p>}
        {!ia && !erro && <p className="note">Esta parte precisa de um modelo de linguagem. Se o servidor já tem chave grátis nas variáveis de ambiente, funciona sozinha; senão, configure em Conexões → Conselho de IAs. Sem isso, use as aulas prontas abaixo.</p>}
      </form>
    );
  }

  const total = aula.secoes.length;
  const fim = i >= total;
  const r = aula.relatorio;
  const ouvir = () => (voz.falando ? voz.parar() : secao && voz.falar(secao.fala));

  return (
    <div className="aulauni">
      <div className="aula-top">
        <button className="ghost" onClick={() => { voz.parar(); setAula(null); }} aria-label="Nova aula">‹ Nova aula</button>
        <div>
          <strong>{aula.titulo}</strong>
          <small>{aula.disciplina} · {aula.nivel} · {fim ? "exercícios" : `parte ${i + 1} de ${total}`}</small>
        </div>
        <span className="bar" role="progressbar" aria-valuenow={Math.min(i, total)} aria-valuemin={0} aria-valuemax={total} aria-label="Progresso da aula">
          <i ref={estilo({ width: `${(Math.min(i, total) / total) * 100}%` })} />
        </span>
      </div>

      {i === 0 && (
        <section className="aulauni-plano" aria-label="Plano da aula">
          <h4>Objetivos</h4>
          <ul>{aula.objetivos.map((o) => <li key={o}><Markdown text={o} /></li>)}</ul>
          {aula.prerequisitos.length > 0 && <p className="note">Pré-requisitos: {aula.prerequisitos.join("; ")}.</p>}
        </section>
      )}

      {secao && (
        <>
          <section className="lousa" aria-label="Lousa">
            <header>{secao.titulo}</header>
            <ul>
              {secao.quadro.slice(0, linhas).map((l, k) => (
                <li key={k}><Markdown text={l} /></li>
              ))}
            </ul>
            {linhas < secao.quadro.length && <button className="ghost" onClick={() => setLinhas(secao.quadro.length)}>Mostrar tudo</button>}
            {secao.exemplo && linhas >= secao.quadro.length && (
              <div className="lousa-exemplo">
                <button className="ghost" onClick={() => setExemplo((x) => !x)} aria-expanded={exemplo}>{exemplo ? "Esconder o exemplo resolvido" : "Ver o exemplo resolvido"}</button>
                {exemplo && (
                  <div>
                    <Markdown text={`**Exemplo.** ${secao.exemplo.enunciado}`} />
                    <Markdown text={secao.exemplo.resolucao} />
                  </div>
                )}
              </div>
            )}
          </section>
          <section className="prof" aria-live="polite">
            <header>
              <b>Professor</b>
              <small>{voz.falando ? "falando…" : "pronto"}</small>
              <button className="ghost" onClick={ouvir}>{voz.falando ? "Parar" : "Ouvir a explicação"}</button>
              <button className="ghost" onClick={() => voz.setFeminina(!voz.feminina)} aria-pressed={voz.feminina}>Voz {voz.feminina ? "feminina" : "masculina"}</button>
            </header>
            <p>{secao.fala}</p>
          </section>
        </>
      )}

      {fim && (
        <section className="aulauni-fim">
          <h4>Exercícios</h4>
          {aula.exercicios.length === 0 && <p className="note">Nenhum exercício passou na conferência desta vez. Gere a aula de novo para ter exercícios.</p>}
          {aula.exercicios.map((e, k) => {
            const marcada = resp[k];
            return (
              <div key={k} className="pergunta">
                <Markdown text={`**${k + 1}.** ${e.enunciado}`} />
                <div role="radiogroup" aria-label={`Alternativas do exercício ${k + 1}`}>
                  {e.opcoes.map((o, a) => (
                    <button key={a} role="radio" aria-checked={marcada === a} disabled={marcada !== undefined} className={`opcao ${marcada === undefined ? "" : a === e.certa ? "certa" : marcada === a ? "errada" : ""}`} onClick={() => setResp((x) => ({ ...x, [k]: a }))}>
                      <Markdown text={o} />
                    </button>
                  ))}
                </div>
                {marcada !== undefined && (
                  <div role="status" className={`feedback ${marcada === e.certa ? "ok" : "no"}`}>
                    <b>{marcada === e.certa ? "Correto. " : "Não foi dessa vez. "}</b>
                    <Markdown text={e.resolucao} />
                    {!e.verificado && <small> Gabarito não conferido por uma segunda leitura.</small>}
                  </div>
                )}
              </div>
            );
          })}
          {aula.erros_comuns.length > 0 && (
            <>
              <h4>Erros comuns</h4>
              <ul>{aula.erros_comuns.map((x) => <li key={x}><Markdown text={x} /></li>)}</ul>
            </>
          )}
          <h4>Síntese</h4>
          <Markdown text={aula.sintese} />
          {aula.leituras.length > 0 && <p className="note">Para aprofundar: {aula.leituras.join("; ")}. Confira a edição e a disponibilidade na Biblioteca.</p>}
          <p className="note">
            Aula escrita por {meta?.modelo || "modelo de IA"}. {meta?.revisor ? `Exercícios conferidos por segunda leitura (${meta.revisor}): ${r.confirmados} confirmados, ${r.descartados} descartados por divergência.` : "Os exercícios não passaram por segunda leitura."} Modelos de linguagem erram: para prova ou decisão importante, confirme no livro-texto.
          </p>
          <div className="row">
            <button className="ask" onClick={() => onAsk("estudos", `Acabei a aula "${aula.titulo}". Monte um plano de estudo de 7 dias para eu fixar esse tema, com exercícios extras.`)}>Plano de estudo de 7 dias</button>
            <button className="ghost" onClick={() => { voz.parar(); setAula(null); }}>Nova aula</button>
          </div>
        </section>
      )}

      <nav className="aulauni-nav" aria-label="Partes da aula">
        <button className="ghost" disabled={i === 0} onClick={() => { voz.parar(); setI(i - 1); }}>‹ Anterior</button>
        <button className="ask" disabled={fim} onClick={() => { voz.parar(); setI(i + 1); }}>{i + 1 < total ? "Próxima parte" : "Ir aos exercícios"}</button>
      </nav>
    </div>
  );
}
