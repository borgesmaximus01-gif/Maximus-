"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MODE_MAP } from "@/lib/modes";
import { MODE_IDS, type ModeId } from "@/lib/security";
import { vizinhos } from "@/lib/neural/embeddings";
import { buscar, pensar, type Achado, type Pensamento } from "@/lib/neural/memoria";
import type { Progresso } from "@/lib/neural/roteador";
import { assinar, construirTudo, garantirRoteador, lerConfig, salvarConfig, sessao, type TrechoChat } from "@/lib/neural/sessao";
import { apagarWeb, buscarNaWeb, lerPaginaWeb, listarWeb, salvarWeb, WEB_LIMITES, type LinkWeb, type PaginaWeb, type ResultadoBusca } from "@/lib/neural/web";
import { definirMemoria, definirPensamento, viz } from "@/lib/neural/viz";
import { listarDocs } from "@/lib/docs";
import { CORES_GRUPO } from "./CerebroModel";
import MemoriaMaxPainel from "./MemoriaMaxPainel";
import AprendizadoPainel from "./AprendizadoPainel";
import SkillsPainel from "./SkillsPainel";
import TelemetriaPainel from "./TelemetriaPainel";

export type PedidoCerebro = { tipo: "url" | "busca" | "pensar"; texto: string; n: number };
type Sub = "pensar" | "redes" | "memoria";
const SUBS: [Sub, string][] = [
  ["pensar", "Pensar"],
  ["redes", "Redes"],
  ["memoria", "Memória"],
];

const pct = (x: number) => `${Math.round(x * 100)}%`;
const FONTE_NOME = { app: "conhecimento do app", doc: "seu documento", web: "página da web", conversa: "conversa" } as const;

/** Linha simples (SVG) para curvas de aprendizado. */
function Curva({ ys, rotulo, cor = "var(--gold)" }: { ys: number[]; rotulo: string; cor?: string }) {
  const W = 220;
  const H = 54;
  if (ys.length < 2) return <svg className="curva" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${rotulo}: ainda sem dados`} />;
  const max = Math.max(...ys);
  const min = Math.min(...ys);
  const pts = ys.map((y, i) => `${((i / (ys.length - 1)) * (W - 4) + 2).toFixed(1)},${(H - 4 - ((y - min) / (max - min || 1)) * (H - 8)).toFixed(1)}`).join(" ");
  return (
    <svg className="curva" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${rotulo}: de ${ys[0].toFixed(2)} para ${ys[ys.length - 1].toFixed(2)}`}>
      <line x1="2" y1={H - 2} x2={W - 2} y2={H - 2} stroke="currentColor" strokeOpacity="0.2" />
      <polyline points={pts} fill="none" stroke={cor} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/** Desenho da rede roteadora com os valores REAIS da última frase: palavras → neurônios ocultos → assuntos. */
function DiagramaRede({ frase }: { frase: string }) {
  const rot = sessao.roteador;
  const dados = useMemo(() => {
    if (!rot || frase.trim().length < 3) return null;
    const r = rot.rotear(frase);
    const exp = rot.explicar(frase).slice(0, 6);
    return { r, exp };
  }, [rot, frase, sessao.roteador?.epocas]);
  if (!rot || !dados) return <p className="note">Escreva uma frase para ver a rede trabalhando.</p>;
  const { r, exp } = dados;
  const W1 = rot.rede.W[1];
  const nOut = MODE_IDS.length;
  const maxA = Math.max(1e-9, ...r.oculta);
  const topo = r.oculta.map((a, j) => ({ a, j })).sort((x, y) => y.a - x.a).slice(0, 10);
  const COL = 8;
  const gx = (j: number) => 190 + (j % COL) * 15 + 7;
  const gy = (j: number) => 28 + Math.floor(j / COL) * 15 + 7;
  const oy = (k: number) => 16 + k * 20;
  const ordem = r.p.map((p, k) => ({ p, k })).sort((a, b) => b.p - a.p);
  const maxPeso = Math.max(1e-9, ...exp.map((e) => Math.abs(e.peso)));
  return (
    <svg className="rede-svg" viewBox="0 0 470 200" role="img" aria-label={`A rede leu a frase e escolheu ${MODE_MAP[r.modo].nome} com ${pct(r.confianca)} de confiança`}>
      <g>
        {exp.map((e, i) => (
          <g key={e.palavra}>
            <text x="0" y={34 + i * 24} className="rt">
              {e.palavra.slice(0, 14)}
            </text>
            <rect x="0" y={38 + i * 24} width={Math.max(2, (Math.abs(e.peso) / maxPeso) * 80)} height="3" fill={e.peso >= 0 ? "var(--gold)" : "var(--wine)"} />
            <line x1="92" y1={32 + i * 24} x2="186" y2={51} stroke="var(--gold)" strokeOpacity={0.12 + 0.3 * (Math.abs(e.peso) / maxPeso)} />
          </g>
        ))}
      </g>
      {topo.flatMap(({ a, j }) =>
        r.p.map((_, k) => {
          const c = a * W1[j * nOut + k];
          if (Math.abs(c) < 0.25) return null;
          return <line key={`${j}-${k}`} x1={gx(j)} y1={gy(j)} x2="352" y2={oy(k) + 3} stroke={c > 0 ? "var(--gold)" : "var(--wine)"} strokeOpacity={Math.min(0.75, Math.abs(c) / 3)} strokeWidth={Math.min(2.2, 0.4 + Math.abs(c) / 2)} />;
        }),
      )}
      {r.oculta.map((a, j) => (
        <rect key={j} x={190 + (j % COL) * 15} y={28 + Math.floor(j / COL) * 15} width="12" height="12" rx="2" fill="var(--gold)" fillOpacity={0.08 + 0.92 * (a / maxA)} stroke="var(--line)" />
      ))}
      <text x="190" y="14" className="rt dim">
        48 neurônios ocultos
      </text>
      <text x="0" y="12" className="rt dim">
        palavras que pesaram
      </text>
      {ordem.map(({ p, k }) => (
        <g key={k}>
          <text x="358" y={oy(k) + 7} className={k === MODE_IDS.indexOf(r.modo) ? "rt on" : "rt"}>
            {MODE_MAP[MODE_IDS[k]].nome}
          </text>
          <rect x="420" y={oy(k) - 1} width={Math.max(1, p * 46)} height="8" fill={k === MODE_IDS.indexOf(r.modo) ? "var(--gold)" : "var(--royal-lt)"} fillOpacity={k === MODE_IDS.indexOf(r.modo) ? 1 : 0.55} />
        </g>
      ))}
    </svg>
  );
}

export default function Cerebro({ pedido, onAsk, modoAtual, onMode }: { pedido?: PedidoCerebro; onAsk: (modo: ModeId, texto: string, trechos?: TrechoChat[]) => void; modoAtual: ModeId; onMode: (m: ModeId) => void }) {
  const [sub, setSub] = useState<Sub>("pensar");
  const [, forca] = useState(0);
  const [rotProg, setRotProg] = useState<Progresso | null>(null);
  const [embProg, setEmbProg] = useState<{ epoca: number; total: number } | null>(null);
  const [erroInicial, setErroInicial] = useState("");

  // Pensar
  const [q, setQ] = useState("");
  const [pens, setPens] = useState<Pensamento | null>(null);
  const [achados, setAchados] = useState<Achado[]>([]);
  const [perguntado, setPerguntado] = useState("");

  // Redes
  const [frase, setFrase] = useState("");
  const [fraseDeb, setFraseDeb] = useState("");
  const [palavra, setPalavra] = useState("");
  const [ensino, setEnsino] = useState<ModeId>("nutricao");
  const [resEnsino, setResEnsino] = useState("");

  // Memória / web
  const [entrada, setEntrada] = useState("");
  const [lang, setLang] = useState<"pt" | "en">("pt");
  const [resultados, setResultados] = useState<ResultadoBusca[]>([]);
  const [links, setLinks] = useState<LinkWeb[]>([]);
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [paginas, setPaginas] = useState<PaginaWeb[]>([]);
  const [docsN, setDocsN] = useState(0);
  const [noChat, setNoChat] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => assinar(() => forca((x) => x + 1)), []);

  useEffect(() => {
    setNoChat(lerConfig().memoriaNoChat);
    void listarWeb().then(setPaginas, () => {});
    void listarDocs().then((d) => setDocsN(d.length), () => {});
    let vivo = true;
    garantirRoteador((p) => vivo && setRotProg(p)).catch(() => setErroInicial("Não consegui treinar a rede roteadora neste navegador."));
    construirTudo((p) => vivo && setEmbProg(p))
      .then((m) => {
        if (vivo || viz.memoria !== m) definirMemoria(m);
      })
      .catch(() => setErroInicial("Não consegui treinar a memória neste navegador."));
    return () => {
      vivo = false;
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, []);

  const mem = sessao.memoria;
  const rot = sessao.roteador;

  useEffect(() => {
    const t = setTimeout(() => setFraseDeb(frase), 180);
    return () => clearTimeout(t);
  }, [frase]);

  const rodarPensar = useCallback(
    (texto: string) => {
      const t = texto.trim();
      if (!t || !sessao.memoria) return;
      const m = sessao.memoria;
      const p = pensar(m, t);
      setPens(p);
      setAchados(buscar(m, t, 5));
      setPerguntado(t);
      definirPensamento(p.passos);
    },
    [],
  );

  const refazer = useCallback(() => {
    setEmbProg({ epoca: 0, total: 1 });
    construirTudo((p) => setEmbProg(p), true)
      .then((m) => {
        definirMemoria(m);
        setPens(null);
        setAchados([]);
      })
      .catch(() => setMsg("Não consegui retreinar a memória."));
  }, []);

  const agendar = useCallback(() => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(refazer, 1500);
  }, [refazer]);

  const aprenderUrl = useCallback(
    async (url: string) => {
      if (paginas.length >= WEB_LIMITES.paginas && !paginas.some((p) => p.url === url)) {
        setMsg(`Limite de ${WEB_LIMITES.paginas} páginas atingido. Apague alguma para ler outra.`);
        return;
      }
      setOcupado(true);
      setMsg("Lendo a página…");
      try {
        const { pagina, links: l } = await lerPaginaWeb(url);
        await salvarWeb(pagina);
        setPaginas(await listarWeb());
        setLinks(l.slice(0, 12));
        setMsg(`Li “${pagina.titulo}” (${pagina.texto.length.toLocaleString("pt-BR")} caracteres). A memória vai reaprender com ela.`);
        agendar();
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "Não consegui ler essa página.");
      } finally {
        setOcupado(false);
      }
    },
    [paginas, agendar],
  );

  const procurar = useCallback(
    async (texto: string) => {
      const t = texto.trim();
      if (!t) return;
      setLinks([]);
      if (/^https?:\/\//i.test(t)) {
        setResultados([]);
        await aprenderUrl(t);
        return;
      }
      setOcupado(true);
      setMsg("Buscando na Wikipédia…");
      try {
        const r = await buscarNaWeb(t, lang);
        setResultados(r);
        setMsg(r.length ? "Escolha o que o MAXIMUS deve ler." : "Nada encontrado. Tente outras palavras.");
      } catch (e) {
        setMsg(e instanceof Error ? e.message : "A busca falhou.");
      } finally {
        setOcupado(false);
      }
    },
    [lang, aprenderUrl],
  );

  // pedidos vindos da linha de comando
  const visto = useRef(0);
  useEffect(() => {
    if (!pedido || pedido.n === visto.current) return;
    visto.current = pedido.n;
    if (pedido.tipo === "pensar") {
      setSub("pensar");
      setQ(pedido.texto);
      if (sessao.memoria) rodarPensar(pedido.texto);
    } else {
      setSub("memoria");
      setEntrada(pedido.texto);
      void procurar(pedido.texto);
    }
  }, [pedido, rodarPensar, procurar]);

  // cliques e passagens do mouse no 3D
  const refPensar = useRef(rodarPensar);
  refPensar.current = rodarPensar;
  useEffect(() => {
    viz.aoClicar = (p) => {
      setSub("pensar");
      setQ(p);
      refPensar.current(p);
    };
    return () => {
      viz.aoClicar = null;
      viz.aoPassar = null;
    };
  }, []);

  const prontoMem = Boolean(mem) && !sessao.construindoMemoria;
  const pronto = Boolean(rot);
  const val = rot ? rot.rede.acuracia(rot.validacao) : 0;
  const nPass = (f: string) => (mem ? mem.passagens.filter((p) => p.fonte === f).length : 0);
  const vizs = useMemo(() => (mem && palavra.trim() ? vizinhos(mem.emb, palavra, 8) : []), [mem, palavra]);

  return (
    <div className="panel cerebro">
      <div className="seg-btns" role="group" aria-label="Seção do Cérebro">
        {SUBS.map(([id, nome]) => (
          <button key={id} type="button" className={sub === id ? "on" : ""} aria-pressed={sub === id} onClick={() => setSub(id)}>
            {nome}
          </button>
        ))}
      </div>

      <p className="lead">
        {sessao.construindoMemoria
          ? `Treinando a memória… época ${embProg?.epoca ?? 0} de ${embProg?.total ?? "?"}`
          : mem
            ? `${mem.emb.palavras.length.toLocaleString("pt-BR")} conceitos em ${mem.passagens.length.toLocaleString("pt-BR")} trechos · rede de assuntos ${pronto ? `acerta ${pct(val)} de frases que nunca viu` : "em treino"}`
            : "Acordando as redes neurais…"}
      </p>
      {erroInicial && <p className="erro" role="alert">{erroInicial}</p>}
      {sessao.construindoMemoria && embProg && <progress className="mini" max={embProg.total} value={embProg.epoca} aria-label="Progresso do treino da memória" />}

      {sub === "pensar" && (
        <section className="sub" aria-label="Pensar">
          <form
            className="linha-form"
            onSubmit={(e) => {
              e.preventDefault();
              rodarPensar(q);
            }}
          >
            <label className="field grow">
              <span>Pergunte à memória</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: sono e memória, juros compostos, hábito" maxLength={200} />
            </label>
            <button type="submit" className="ask" disabled={!prontoMem || !q.trim()}>
              Pensar
            </button>
          </form>
          <p className="note">A pergunta acende os conceitos que a rede conhece e a ativação escorre pelas ligações que ela aprendeu. Clique num ponto do mapa 3D para pensar nele.</p>

          {pens && (
            <div className="resultado">
              {pens.desconhecidas.length > 0 && (
                <p className="note">
                  {pens.conhecidas.length ? "Não conheço ainda: " : "Nenhuma dessas palavras está na minha memória: "}
                  <b>{pens.desconhecidas.join(", ")}</b>. Ensine-me na aba Memória (documentos ou web).
                </p>
              )}
              {pens.conceitos.length > 0 && (
                <>
                  <h3 className="h3">Associações da rede</h3>
                  <ol className="assoc" aria-label="Conceitos ativados, do mais forte ao mais fraco">
                    {pens.conceitos.map((c) => (
                      <li key={c.palavra}>
                        <button type="button" className="chip" onClick={() => { setQ(c.palavra); rodarPensar(c.palavra); }}>
                          {c.palavra}
                        </button>
                        <svg viewBox="0 0 60 6" aria-hidden="true" className="barra-mini">
                          <rect width="60" height="6" fill="var(--line)" />
                          <rect width={Math.max(2, c.a * 60)} height="6" fill="var(--gold)" />
                        </svg>
                      </li>
                    ))}
                  </ol>
                </>
              )}
              <h3 className="h3">O que a memória lembra</h3>
              {achados.length === 0 && <p className="note">Nada relevante nos trechos que conheço.</p>}
              <ul className="trechos">
                {achados.map((a) => (
                  <li key={a.passagem.id + a.score}>
                    <div className="topo">
                      <b>{a.passagem.titulo}</b>
                      <span className="tag-fonte">{FONTE_NOME[a.passagem.fonte]}</span>
                    </div>
                    <p>{a.passagem.texto.slice(0, 300)}{a.passagem.texto.length > 300 ? "…" : ""}</p>
                    <small>
                      Neural {pct(a.neural)} · palavras {pct(a.lexical)}
                      {a.passagem.url && <> · <a href={a.passagem.url} target="_blank" rel="noopener noreferrer">abrir a fonte</a></>}
                    </small>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="ask"
                onClick={() => {
                  const tr: TrechoChat[] = achados
                    .filter((a) => a.passagem.fonte !== "app")
                    .slice(0, 3)
                    .map((a) => ({ fonte: a.passagem.fonte as "doc" | "web", titulo: a.passagem.titulo.slice(0, 80), trecho: a.passagem.texto.slice(0, 420) }));
                  onAsk(modoAtual, perguntado, tr);
                }}
              >
                Perguntar ao MAXIMUS com isso
              </button>
              <p className="note">Só trechos dos seus documentos e das páginas lidas seguem com a pergunta (até 3). O conhecimento embutido do app não é reenviado.</p>
            </div>
          )}
        </section>
      )}

      {sub === "redes" && (
        <section className="sub" aria-label="Redes neurais">
          <h3 className="h3">Roteador de assuntos</h3>
          <p className="note">
            Rede de 3 camadas (2048 entradas → 48 neurônios → {MODE_IDS.length} assuntos) treinada aqui, no seu navegador, por retropropagação com o otimizador Adam. Ela lê uma frase e decide a qual modo ela pertence.
          </p>
          <div className="duas">
            <div>
              <Curva ys={rot?.historico.map((h) => h.perda) ?? []} rotulo="Perda de treino" />
              <small>perda (cai ao aprender)</small>
            </div>
            <div>
              <Curva ys={rot?.historico.map((h) => h.acVal) ?? []} rotulo="Acerto em frases inéditas" cor="var(--royal-lt)" />
              <small>acerto em frases nunca vistas: {pct(val)}</small>
            </div>
          </div>
          <label className="field">
            <span>Escreva uma frase</span>
            <input value={frase} onChange={(e) => setFrase(e.target.value)} placeholder="Ex.: perco o sono toda noite" maxLength={200} />
          </label>
          <DiagramaRede frase={fraseDeb} />
          {rot && fraseDeb.trim().length >= 3 && (
            <div className="ensinar">
              <label className="field">
                <span>Se estiver errado, ensine o assunto certo</span>
                <select value={ensino} onChange={(e) => setEnsino(e.target.value as ModeId)}>
                  {MODE_IDS.map((id) => (
                    <option key={id} value={id}>
                      {MODE_MAP[id].nome}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="ask"
                onClick={async () => {
                  const { antes, depois } = await rot.aprender(fraseDeb, ensino);
                  const i = MODE_IDS.indexOf(ensino);
                  const c = lerConfig();
                  salvarConfig({ ...c, extras: [...c.extras, { texto: fraseDeb.slice(0, 300), modo: ensino }].slice(-200) });
                  setResEnsino(`Antes: ${pct(antes.p[i])} em ${MODE_MAP[ensino].nome}. Depois: ${pct(depois.p[i])}. A correção foi guardada neste navegador.`);
                  setFraseDeb((f) => f + " ");
                }}
              >
                Ensinar
              </button>
              {resEnsino && <p className="note" role="status">{resEnsino}</p>}
            </div>
          )}

          <h3 className="h3">Embeddings (word2vec)</h3>
          <p className="note">
            Cada palavra vira {mem?.emb.dim ?? 24} números, aprendidos ao prever quais palavras aparecem juntas (skip-gram com amostragem negativa). Palavras de contextos parecidos ficam perto.
          </p>
          <div className="duas">
            <div>
              <Curva ys={mem?.emb.perdas ?? []} rotulo="Perda do word2vec" />
              <small>perda por época ({mem?.emb.perdas.length ?? 0} épocas)</small>
            </div>
            <dl className="mini-stats">
              <dt>vocabulário</dt>
              <dd>{mem?.emb.palavras.length.toLocaleString("pt-BR") ?? "–"}</dd>
              <dt>trechos</dt>
              <dd>{mem?.passagens.length.toLocaleString("pt-BR") ?? "–"}</dd>
            </dl>
          </div>
          <label className="field">
            <span>Vizinhos de uma palavra</span>
            <input value={palavra} onChange={(e) => setPalavra(e.target.value)} placeholder="Ex.: sono, hábito, dinheiro" maxLength={40} />
          </label>
          {palavra.trim() && vizs.length === 0 && <p className="note">Essa palavra não está no vocabulário da rede (ela só conhece o que já leu).</p>}
          {vizs.length > 0 && (
            <ul className="viz-lista" aria-label={`Palavras mais próximas de ${palavra}`}>
              {vizs.map((v) => (
                <li key={v.palavra}>
                  <span>{v.palavra}</span>
                  <svg viewBox="0 0 60 6" aria-hidden="true" className="barra-mini">
                    <rect width="60" height="6" fill="var(--line)" />
                    <rect width={Math.max(1, Math.max(0, v.sim) * 60)} height="6" fill="var(--royal-lt)" />
                  </svg>
                  <small>{v.sim.toFixed(2)}</small>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {sub === "memoria" && (
        <section className="sub" aria-label="Memória">
          <MemoriaMaxPainel />
          <AprendizadoPainel />
          <SkillsPainel />
          <TelemetriaPainel />
          <dl className="fontes">
            <div><dt>Conhecimento do app</dt><dd>{nPass("app")}</dd></div>
            <div><dt>Seus documentos</dt><dd>{nPass("doc")}{docsN ? ` (${docsN} arq.)` : ""}</dd></div>
            <div><dt>Páginas da web</dt><dd>{nPass("web")}{paginas.length ? ` (${paginas.length} pág.)` : ""}</dd></div>
          </dl>

          <label className="check-inline">
            <input
              type="checkbox"
              checked={noChat}
              onChange={(e) => {
                setNoChat(e.target.checked);
                salvarConfig({ ...lerConfig(), memoriaNoChat: e.target.checked });
              }}
            />
            <span>Usar minha memória nas respostas do chat. Trechos relevantes dos seus documentos e das páginas lidas (até 3, 420 caracteres cada) seguem com a pergunta ao modelo.</span>
          </label>

          <h3 className="h3">Aprender da web</h3>
          <p className="note">O MAXIMUS lê páginas públicas que você indicar, ou que achar pelo assunto na Wikipédia, e guarda só o texto neste navegador. Ele não vê “tudo da internet”: lê o que você manda ler.</p>
          <form
            className="linha-form"
            onSubmit={(e) => {
              e.preventDefault();
              void procurar(entrada);
            }}
          >
            <label className="field grow">
              <span>Assunto ou endereço (https://…)</span>
              <input value={entrada} onChange={(e) => setEntrada(e.target.value)} placeholder="Ex.: fotossíntese, ou https://pt.wikipedia.org/wiki/Sono" maxLength={600} />
            </label>
            <label className="field estreito">
              <span>Idioma</span>
              <select value={lang} onChange={(e) => setLang(e.target.value as "pt" | "en")}>
                <option value="pt">Português</option>
                <option value="en">English</option>
              </select>
            </label>
            <button type="submit" className="ask" disabled={ocupado || entrada.trim().length < 2}>
              {ocupado ? "Aguarde…" : "Buscar"}
            </button>
          </form>
          {msg && <p className="note" role="status">{msg}</p>}

          {resultados.length > 0 && (
            <ul className="trechos">
              {resultados.map((r) => (
                <li key={r.url}>
                  <div className="topo">
                    <b>{r.titulo}</b>
                    <button type="button" className="ask peq" disabled={ocupado} onClick={() => void aprenderUrl(r.url)}>
                      Ler e aprender
                    </button>
                  </div>
                  <p>{r.trecho}</p>
                </li>
              ))}
            </ul>
          )}
          {links.length > 0 && (
            <>
              <h3 className="h3">Links da página lida</h3>
              <ul className="links">
                {links.map((l) => (
                  <li key={l.url}>
                    <button type="button" className="ask peq" disabled={ocupado} onClick={() => void aprenderUrl(l.url)}>
                      Ler
                    </button>
                    <span title={l.url}>{l.texto}</span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {paginas.length > 0 && (
            <>
              <h3 className="h3">Páginas na memória</h3>
              <ul className="links">
                {paginas.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="ask peq danger"
                      aria-label={`Esquecer ${p.titulo}`}
                      onClick={async () => {
                        await apagarWeb(p.id);
                        setPaginas(await listarWeb());
                        agendar();
                      }}
                    >
                      Esquecer
                    </button>
                    <span title={p.url}>{p.titulo}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button type="button" className="ask" onClick={refazer} disabled={sessao.construindoMemoria}>
            Reaprender agora
          </button>
        </section>
      )}
    </div>
  );
}
