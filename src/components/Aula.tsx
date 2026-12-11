"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AGENTS } from "@/lib/agents";
import { addTask } from "@/lib/agenda";
import { CURSOS, CURSO_MAP, buscarCurso, embaralhar, falasDoPasso, linhaDoQuadro, notaFinal, paraVoz, type Curso } from "@/lib/aula";
import { cursoDeAula, falaDoTexto, interpretarPedido, lerGuardada } from "@/lib/aulaIA";
import type { AulaVerificada } from "@/lib/aulaUni";
import { montarAula } from "@/lib/aulaLivre";
import { PALCO_VAZIO, definirPalco, limparPalco } from "@/lib/aulaPalco";
import { cabecalhosIA, temIA } from "@/lib/conselho";
import Markdown from "./Markdown";
import Pratica from "./Pratica";
import { lerEstados, registrarAula, salvarEstados } from "@/lib/pratica";
import { somaDias } from "@/lib/calc";
import { concluirAula, type State } from "@/lib/store";
import type { ModeId } from "@/lib/security";
import { estilo } from "@/lib/estilo";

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

/* ----------------------------------------------------------------- voz do professor */
const LS_VOZ = "maximus.aula.voz";
const LS_GERADAS = "maximus.aula.geradas.v2";

export const vozLigadaPadrao = () => {
  try {
    return localStorage.getItem(LS_VOZ) !== "0"; // ligada por padrão
  } catch {
    return true;
  }
};

function escolherVoz(): SpeechSynthesisVoice | undefined {
  const vs = window.speechSynthesis?.getVoices?.() ?? [];
  const pt = vs.filter((v) => v.lang.toLowerCase().startsWith("pt"));
  const br = pt.filter((v) => v.lang.toLowerCase().replace("_", "-") === "pt-br");
  const base = br.length ? br : pt;
  return base.find((v) => /natural|neural|online/i.test(v.name)) ?? base.find((v) => /google/i.test(v.name)) ?? base[0];
}

/** Quebra em frases curtas: o navegador corta falas longas no meio. */
export function frases(t: string, max = 220): string[] {
  const out: string[] = [];
  for (const f of t.split(/(?<=[.!?:;])\s+/)) {
    let r = f.trim();
    while (r.length > max) {
      const cut = r.lastIndexOf(", ", max);
      const i = cut > 60 ? cut + 1 : max;
      out.push(r.slice(0, i).trim());
      r = r.slice(i).trim();
    }
    if (r) out.push(r);
  }
  return out;
}

function cancelarFala() {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* sem voz */
  }
}

/** Fala o texto em sequência de frases e chama `fim` ao terminar (ou se a voz falhar). */
function falar(texto: string, fim: () => void): () => void {
  const s = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  if (!s || typeof SpeechSynthesisUtterance === "undefined") {
    fim();
    return () => {};
  }
  let parou = false;
  const lista = frases(texto);
  const voz = escolherVoz();
  const esperado = texto.length * 95 + 5000; // se a voz travar, segue assim mesmo
  const dog = setTimeout(() => {
    if (!parou) {
      parou = true;
      cancelarFala();
      fim();
    }
  }, esperado);
  const proxima = (i: number) => {
    if (parou) return;
    if (i >= lista.length) {
      parou = true;
      clearTimeout(dog);
      fim();
      return;
    }
    const u = new SpeechSynthesisUtterance(lista[i]);
    u.lang = "pt-BR";
    u.rate = 0.98;
    u.pitch = 1;
    if (voz) u.voice = voz;
    u.onend = () => proxima(i + 1);
    u.onerror = () => proxima(i + 1);
    s.speak(u);
  };
  cancelarFala();
  proxima(0);
  return () => {
    parou = true;
    clearTimeout(dog);
    cancelarFala();
  };
}

/* ----------------------------------------------------------------- aulas geradas */
type Guardada = { aula: AulaVerificada; minutos: number };
function lerGeradas(): Curso[] {
  try {
    const l = JSON.parse(localStorage.getItem(LS_GERADAS) ?? "[]") as { aula: unknown; minutos?: number }[];
    return l.flatMap((g) => {
      const a = lerGuardada(g?.aula);
      return a ? [cursoDeAula(a, typeof g.minutos === "number" ? g.minutos : 30)] : [];
    });
  } catch {
    return [];
  }
}
function guardarGerada(aula: AulaVerificada, minutos: number) {
  try {
    const id = cursoDeAula(aula).id;
    const atuais = (JSON.parse(localStorage.getItem(LS_GERADAS) ?? "[]") as Guardada[]).filter((g) => cursoDeAula(g.aula).id !== id);
    localStorage.setItem(LS_GERADAS, JSON.stringify([{ aula, minutos }, ...atuais].slice(0, 8)));
  } catch {
    /* armazenamento cheio ou bloqueado */
  }
}

/* ----------------------------------------------------------------- tela */
/** Linha do quadro: aulas da IA trazem Markdown e fórmulas LaTeX; as escritas à mão são texto puro. */
const Linha = ({ t, md }: { t: string; md: boolean }) => (md ? <Markdown text={t} /> : <>{t}</>);

/** O que a sala 3D escreve no quadro dela: texto simples, sem marcas. */
const planoPalco = (t: string) => t.replace(/\$\$?([^$]+)\$\$?/g, "$1").replace(/\\[a-zA-Z]+/g, "").replace(/[{}*_`]/g, "");

export default function Aula({ state, onChange, onAsk, hojeIso, cursoInicial, temaInicial }: Props) {
  const [ativo, setAtivo] = useState<Curso | null>(cursoInicial && CURSO_MAP[cursoInicial] ? CURSO_MAP[cursoInicial] : null);
  const [geradas, setGeradas] = useState<Curso[]>([]);
  const [pedido, setPedido] = useState(temaInicial ?? "");
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro" | "info"; texto: string } | null>(null);
  const [criando, setCriando] = useState(false);
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => setGeradas(lerGeradas()), []);
  useEffect(() => {
    if (cursoInicial && CURSO_MAP[cursoInicial]) setAtivo(CURSO_MAP[cursoInicial]);
  }, [cursoInicial]);
  useEffect(() => () => ctrl.current?.abort(), []);
  // sala 3D vazia (convida a digitar um tema) enquanto nenhuma aula está aberta
  useEffect(() => {
    if (!ativo) definirPalco({ ...PALCO_VAZIO });
  }, [ativo]);

  const criar = useCallback(async (texto: string) => {
    const p = interpretarPedido(texto);
    if (p.tema.length < 2) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setCriando(true);
    definirPalco({ ...PALCO_VAZIO, titulo: p.tema.slice(0, 80), linhas: ["O professor está preparando a aula…"], falando: false });
    const resumo = `Entendi: “${p.tema}”, ${p.disciplina}, nível ${p.nivel}, cerca de ${p.minutos} min, foco em ${p.foco}.`;
    try {
      if (temIA()) {
        setMsg({ tipo: "info", texto: `${resumo} O professor escreve a aula e confere os exercícios com uma segunda leitura (de 30 s a 2 min)…` });
        const r = await fetch("/api/aula", { method: "POST", headers: { "Content-Type": "application/json", ...cabecalhosIA() }, body: JSON.stringify({ tema: p.tema, disciplina: p.disciplina, nivel: p.nivel }), credentials: "same-origin", signal: c.signal });
        const j = (await r.json().catch(() => ({}))) as { aula?: unknown; error?: string };
        const aula = r.ok ? lerGuardada(j.aula) : null;
        if (aula) {
          const curso = cursoDeAula(aula, p.minutos);
          guardarGerada(aula, p.minutos);
          setGeradas(lerGeradas());
          setMsg(null);
          setAtivo(curso);
          return;
        }
        setMsg({ tipo: "info", texto: `${j.error ?? "A IA não devolveu uma aula utilizável."} Vou tentar montar pelo verbete da Wikipédia.` });
      } else {
        const local = buscarCurso(texto);
        if (local) {
          setMsg({ tipo: "info", texto: `Sem IA ligada, abri a aula pronta mais próxima: ${local.titulo}. Para aulas sob medida sobre qualquer assunto, ligue a IA (Conexões → Conselho de IAs).` });
          setAtivo(local);
          return;
        }
        setMsg({ tipo: "info", texto: `${resumo} Sem IA ligada, vou montar a aula pelo verbete da Wikipédia (mais simples, perguntas de completar).` });
      }
      const pronta = await montarAula(p.tema, c.signal, { semIA: true });
      setMsg(pronta.aviso ? { tipo: "info", texto: pronta.aviso } : null);
      setAtivo(pronta.curso);
    } catch (e) {
      if ((e as Error)?.name === "AbortError" || c.signal.aborted) setMsg(null);
      else setMsg({ tipo: "erro", texto: (e as Error)?.message || "Não consegui montar a aula." });
      definirPalco({ ...PALCO_VAZIO });
    } finally {
      setCriando(false);
    }
  }, []);

  const pedidoFeito = useRef<string | null>(null);
  useEffect(() => {
    if (temaInicial && pedidoFeito.current !== temaInicial) {
      pedidoFeito.current = temaInicial;
      setPedido(temaInicial);
      void criar(temaInicial);
    }
  }, [temaInicial, criar]);

  if (!ativo) {
    const uni = CURSOS.filter((c) => c.nivel === "graduacao");
    const intro = CURSOS.filter((c) => c.nivel !== "graduacao");
    const card = (c: Curso) => {
      const nota = state.aulas[c.id];
      return (
        <li key={c.id}>
          <div className="ledger-head">
            <strong>{c.titulo}</strong>
            <small>
              {c.geradoPorIA ? "Criada pela IA · " : ""}
              {AGENTS[c.professor]?.name ?? "Professor"} · {c.minutos} min · {c.passos.length} passos
            </small>
            <p>{c.resumo}</p>
          </div>
          <div className="ledger-act">
            {nota !== undefined && <span className="nota" title="Melhor nota">{nota}%</span>}
            <button onClick={() => setAtivo(c)}>{nota === undefined ? "Entrar na aula" : "Refazer"}</button>
          </div>
        </li>
      );
    };
    return (
      <div className="panel" role="tabpanel">
        <p className="lead">Aulas de nível de graduação: o professor explica em voz alta na sala ao lado, a lousa escreve cada ponto e cada fórmula, ele resolve um exemplo com você e confere o que você entendeu.</p>
        <Pratica hojeIso={hojeIso} />
        <form
          className="pedido-aula"
          onSubmit={(e) => {
            e.preventDefault();
            if (pedido.trim() && !criando) void criar(pedido.trim());
          }}
        >
          <label htmlFor="pedido-aula">O que você quer aprender?</label>
          <textarea id="pedido-aula" value={pedido} onChange={(e) => setPedido(e.target.value)} maxLength={300} rows={2} placeholder="Ex.: integrais por partes, nível faculdade, 30 minutos, com bastante exercício" />
          <div className="row">
            <button type="submit" className="ask" disabled={criando || !pedido.trim()}>
              {criando ? "Preparando a aula…" : "Criar aula sob medida"}
            </button>
            {criando && (
              <button type="button" className="ghost" onClick={() => ctrl.current?.abort()}>
                Cancelar
              </button>
            )}
          </div>
          {msg && (
            <p className={`note aula-msg ${msg.tipo}`} role="status">
              {msg.texto}
            </p>
          )}
        </form>
        {geradas.length > 0 && (
          <>
            <h3 className="sec">Suas aulas criadas</h3>
            <ul className="ledger cursos">{geradas.map(card)}</ul>
          </>
        )}
        <h3 className="sec">Graduação</h3>
        <ul className="ledger cursos">{uni.map(card)}</ul>
        <h3 className="sec">Introduções</h3>
        <ul className="ledger cursos">{intro.map(card)}</ul>
        <p className="note">Aulas criadas pela IA podem conter erros: confira contas e fatos importantes num livro-texto. As introduções de saúde e dinheiro não substituem profissionais.</p>
      </div>
    );
  }
  return <Lesson key={ativo.id} curso={ativo} state={state} onChange={onChange} onAsk={onAsk} hojeIso={hojeIso} onExit={() => { limparPalco(); setAtivo(null); }} />;
}

type Beat = { k: "fala" | "enun" | "res"; t: string };

function Lesson({ curso, state, onChange, onAsk, hojeIso, onExit }: { curso: Curso; state: State; onChange: Props["onChange"]; onAsk: Props["onAsk"]; hojeIso: string; onExit: () => void }) {
  void state;
  const [i, setI] = useState(0);
  const [beat, setBeat] = useState(0);
  const [chars, setChars] = useState(0);
  const [resp, setResp] = useState<number | null>(null);
  const [acertos, setAcertos] = useState(0);
  const [fim, setFim] = useState(false);
  const [duvida, setDuvida] = useState("");
  const [agendado, setAgendado] = useState(false);
  const [voz, setVoz] = useState(true);
  const [pausado, setPausado] = useState(false);
  const [falando, setFalando] = useState(false);
  const seed = useRef(Math.floor(Math.random() * 1e6) + 1);
  const passo = curso.passos[i];
  const prof = AGENTS[curso.professor]?.name ?? "Professor";
  const md = Boolean(curso.geradoPorIA);
  const perg = passo.pergunta;
  const opcoes = useMemo(() => (perg ? embaralhar(perg, seed.current + i * 7) : null), [perg, i]);
  const total = curso.passos.length;
  const nPerguntas = curso.passos.filter((p) => p.pergunta).length;
  const nota = notaFinal(acertos, nPerguntas);

  useEffect(() => setVoz(vozLigadaPadrao()), []);
  useEffect(() => () => { cancelarFala(); limparPalco(); }, []);

  const beats = useMemo<Beat[]>(() => {
    const t = (x: string) => (md ? falaDoTexto(x) : x);
    const b: Beat[] = falasDoPasso(passo).map((x) => ({ k: "fala", t: t(x) }));
    if (passo.exemplo) {
      b.push({ k: "enun", t: `Vamos a um exemplo. ${t(passo.exemplo.enunciado)}` });
      for (const r of passo.exemplo.resolucao) b.push({ k: "res", t: t(r) });
    }
    return b;
  }, [passo, md]);
  const nFala = falasDoPasso(passo).length;

  // novo passo: recomeça
  useEffect(() => {
    setBeat(0);
    setChars(0);
    setResp(null);
    setPausado(false);
  }, [i, curso.id]);

  // O professor conduz: cada "beat" é digitado na legenda ao ritmo da fala e só avança quando a voz termina.
  useEffect(() => {
    if (pausado || beat >= beats.length) {
      setFalando(false);
      return;
    }
    const b = beats[beat];
    let digitou = false;
    let falou = !voz;
    let cancelado = false;
    let tm: ReturnType<typeof setTimeout> | undefined;
    const cps = reduzido() ? 4000 : voz ? 16 : 70;
    const t0 = performance.now();
    setChars(0);
    const checar = () => {
      if (digitou && falou && !cancelado) tm = setTimeout(() => setBeat((x) => x + 1), voz ? 380 : 650);
    };
    const iv = setInterval(() => {
      const n = Math.min(b.t.length, Math.floor(((performance.now() - t0) / 1000) * cps));
      setChars(n);
      if (n >= b.t.length) {
        digitou = true;
        clearInterval(iv);
        checar();
      }
    }, 60);
    let parar = () => {};
    if (voz) {
      setFalando(true);
      parar = falar(paraVoz(b.t), () => {
        falou = true;
        setFalando(false);
        checar();
      });
    }
    return () => {
      cancelado = true;
      clearInterval(iv);
      if (tm) clearTimeout(tm);
      parar();
      setFalando(false);
    };
  }, [beat, beats, voz, pausado, i]);

  const terminouFala = beat >= beats.length;
  const atual = beats[Math.min(beat, beats.length - 1)];
  const L = passo.quadro.length;
  const frac = terminouFala || beat >= nFala ? 1 : (beat + chars / Math.max(1, beats[beat]?.t.length ?? 1)) / nFala;
  const ponto = Math.min(L, Math.ceil(frac * L - 1e-9));
  const passosEx = beats.slice(nFala);
  const exVisivel = Math.max(0, Math.min(passosEx.length, beat - nFala + (terminouFala ? 0 : 1)));

  // a sala 3D mostra o mesmo passo: título e pontos no quadro, professor falando
  useEffect(() => {
    if (fim) return;
    definirPalco({ ativo: true, titulo: passo.titulo, linhas: passo.quadro.slice(0, ponto).map((q) => planoPalco(linhaDoQuadro(q).texto)), falando, passo: i, total });
  }, [passo, ponto, falando, fim, i, total]);

  const alternarVoz = () => {
    const n = !voz;
    setVoz(n);
    try {
      localStorage.setItem(LS_VOZ, n ? "1" : "0");
    } catch {
      /* ignora */
    }
    if (!n) cancelarFala();
  };
  const pular = () => {
    cancelarFala();
    setBeat(beats.length);
  };
  const terminar = () => {
    onChange((s) => concluirAula(s, curso.id, nota));
    salvarEstados(registrarAula(lerEstados(), curso.id, nota, hojeIso)); // agenda a revisão espaçada dos tópicos desta aula
    setFim(true);
    definirPalco({ ativo: true, titulo: "Fim da aula", linhas: [`Você acertou ${acertos} de ${nPerguntas} (${nota}%).`], falando: false, passo: total, total });
  };
  const proximo = () => {
    cancelarFala();
    if (i + 1 < total) setI(i + 1);
    else terminar();
  };

  if (fim) {
    return (
      <div className="panel aula" role="tabpanel">
        <h3 className="sec first">Fim da aula</h3>
        <p className="big-read">
          Você acertou <b>{acertos}</b> de {nPerguntas} ({nota}%). {nota >= 80 ? "Domínio sólido. Agora é espaçar as revisões." : nota >= 50 ? "Bom começo. Releia os pontos que errou e refaça em alguns dias." : "Sem problema: errar aqui é parte do aprender. Refaça a aula amanhã."}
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
          <button className="ghost" onClick={() => onAsk(curso.modo, `Acabei a aula "${curso.titulo}" com ${nota}%. Monte uma lista de exercícios de dificuldade crescente sobre isso, com gabarito comentado.`)}>
            Pedir lista de exercícios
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
        <button className="ghost" onClick={() => { cancelarFala(); onExit(); }} aria-label="Sair da aula">
          ‹ Aulas
        </button>
        <div>
          <strong>{curso.titulo}</strong>
          <small>
            Passo {i + 1} de {total} · {passo.titulo}
          </small>
        </div>
        <span className="bar" role="progressbar" aria-valuenow={i} aria-valuemin={0} aria-valuemax={total} aria-label="Progresso da aula">
          <i ref={estilo({ width: `${((i + (resp !== null || !perg ? 1 : 0)) / total) * 100}%` })} />
        </span>
      </div>
      {curso.geradoPorIA && <p className="note">Aula escrita por IA. Os exercícios marcados como conferidos passaram por uma segunda leitura independente; mesmo assim, confirme o essencial num livro-texto.</p>}

      <section className="lousa" aria-label="Lousa">
        <header>
          <span>{passo.titulo}</span>
          <small>
            {curso.nivel === "graduacao" ? "Graduação" : "Aula"} · {i + 1}/{total}
          </small>
        </header>
        <ul>
          {passo.quadro.slice(0, ponto).map((q) => {
            const l = linhaDoQuadro(q);
            return (
              <li key={q} className={l.formula ? "formula" : ""}>
                <Linha t={l.texto} md={md} />
              </li>
            );
          })}
        </ul>
        {passo.exemplo && exVisivel > 0 && (
          <div className="exemplo" aria-live="polite">
            <b>Exemplo resolvido</b>
            <div className="enunciado">
              <Linha t={passo.exemplo.enunciado} md={md} />
            </div>
            <ol>
              {passo.exemplo.resolucao.slice(0, Math.max(0, exVisivel - 1)).map((r) => (
                <li key={r}>
                  <Linha t={r} md={md} />
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <section className={`prof ${falando ? "fala" : ""}`} aria-live="polite">
        <header>
          <b>{prof}</b>
          <span className="onda" aria-hidden="true">
            <i /><i /><i /><i />
          </span>
          <small>{terminouFala ? "Terminou de explicar" : pausado ? "Em pausa" : voz ? "Falando" : "Lendo"}</small>
          <div className="prof-ctl">
            {!terminouFala && (
              <button className="ghost" onClick={() => { cancelarFala(); setPausado((p) => !p); }} aria-pressed={pausado}>
                {pausado ? "Continuar" : "Pausar"}
              </button>
            )}
            <button className="ghost" onClick={alternarVoz} aria-pressed={voz} title="Liga ou desliga a voz do professor">
              Voz {voz ? "ligada" : "desligada"}
            </button>
            {!terminouFala ? (
              <button className="ghost" onClick={pular}>
                Pular
              </button>
            ) : (
              <button className="ghost" onClick={() => { setBeat(0); setResp(null); }}>
                Ouvir de novo
              </button>
            )}
          </div>
        </header>
        <p className="legenda">{terminouFala ? beats[beats.length - 1].t : atual.t.slice(0, chars)}{!terminouFala && <span className="cursor" aria-hidden="true" />}</p>
      </section>

      {terminouFala && perg && opcoes && (
        <section className="pergunta">
          <div>
            <b>
              <Linha t={perg.texto} md={md} />
            </b>
          </div>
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
                  <Linha t={o} md={md} />
                </button>
              );
            })}
          </div>
          {resp !== null && (
            <div role="status">
              <div className={`feedback ${resp === opcoes.certa ? "ok" : "no"}`}>
                <b>{resp === opcoes.certa ? "Correto. " : "Não foi dessa vez. "}</b>
                <Linha t={perg.porque} md={md} />
                {curso.geradoPorIA && perg.verificado === false && <small> Gabarito não conferido por uma segunda leitura.</small>}
              </div>
              <button className="ask" onClick={proximo}>
                {i + 1 < total ? "Próximo passo" : "Encerrar aula"}
              </button>
            </div>
          )}
        </section>
      )}
      {terminouFala && !perg && (
        <div className="row">
          <button className="ask" onClick={proximo}>
            {i + 1 < total ? "Próximo passo" : "Encerrar aula"}
          </button>
        </div>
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
