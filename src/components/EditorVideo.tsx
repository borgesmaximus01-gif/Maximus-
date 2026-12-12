"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fmtTempo } from "@/lib/audio";
import { cueNoTempo, dividirEmLegendas, distribuir, escreverSrt, lerSrt, limparCues, quebrarLinhas, SRT_MAX_CHARS, type Cue } from "@/lib/legendas";
import {
  AJUSTES_VIDEO_PADRAO,
  FILTROS_VIDEO,
  FORMATOS_VIDEO,
  NOME_FILTRO,
  NOME_FORMATO,
  POS_TITULO,
  TITULO_MAX,
  VIDEO_MAX_BYTES,
  VIDEO_MAX_S,
  escolherMime,
  filtroCss,
  limparVideo,
  opacidadeFade,
  recorteDaFonte,
  tamanhoFinal,
  type AjustesVideo,
  type FiltroVideo,
  type FormatoVideo,
  type PosTitulo,
} from "@/lib/video";

type Grafo = { ctx: AudioContext; ganho: GainNode; saida: MediaStreamAudioDestinationNode };

/** Editor de vídeo no navegador: corta, enquadra (vertical, quadrado, zoom), muda velocidade e cor, põe título e legendas, e exporta regravando o quadro (WebM ou MP4, conforme o navegador). */
export default function EditorVideo({ inicial, nonce, legendasPedido }: { inicial?: Blob | null; nonce?: number; legendasPedido?: { linhas: string[]; n: number } }) {
  const [src, setSrc] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [dur, setDur] = useState(0);
  const [a, setA] = useState<AjustesVideo>(AJUSTES_VIDEO_PADRAO(0));
  const [msg, setMsg] = useState("");
  const [prog, setProg] = useState<number | null>(null);
  const [saida, setSaida] = useState<{ url: string; ext: string } | null>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const grafo = useRef<Grafo | null>(null);
  const cancelar = useRef(false);
  const urlAtual = useRef<string | null>(null);
  const urlSaida = useRef<string | null>(null);
  const [cues, setCues] = useState<Cue[]>([]);
  const [textoLeg, setTextoLeg] = useState("");
  const [queimar, setQueimar] = useState(true);
  const aRef = useRef(a);
  aRef.current = a;
  const cuesRef = useRef<Cue[]>([]);
  const cuesValidas = useMemo(() => (queimar ? limparCues(cues) : []), [cues, queimar]);
  cuesRef.current = cuesValidas;
  const sujo = useRef(true);
  const exportando = useRef(false);
  const precisaPrevia = a.formato !== "original" || a.zoom > 1 || (queimar && cues.length > 0);

  const trocarFonte = (blob: Blob, rotulo: string) => {
    if (blob.size > VIDEO_MAX_BYTES) return setMsg("Vídeo grande demais (limite de 200 MB).");
    if (urlAtual.current) URL.revokeObjectURL(urlAtual.current);
    const url = URL.createObjectURL(blob);
    urlAtual.current = url;
    setSrc(url);
    setNome(rotulo);
    setDur(0);
    setSaida(null);
    setMsg("Carregando…");
  };

  useEffect(() => {
    if (inicial) trocarFonte(inicial, "Vídeo gerado");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicial, nonce]);

  // roteiro vindo da Fábrica: vira o texto das legendas e, com vídeo aberto, já é espalhado pelo trecho
  const ultimoPedido = useRef(0);
  useEffect(() => {
    if (!legendasPedido || legendasPedido.n === ultimoPedido.current) return;
    ultimoPedido.current = legendasPedido.n;
    const linhas = legendasPedido.linhas.slice(0, 200);
    setTextoLeg(linhas.join("\n"));
    setMsg("Roteiro recebido. Abra um vídeo e toque em “Espalhar no trecho” para criar as legendas.");
  }, [legendasPedido]);

  useEffect(
    () => () => {
      cancelar.current = true;
      if (urlAtual.current) URL.revokeObjectURL(urlAtual.current);
      if (urlSaida.current) URL.revokeObjectURL(urlSaida.current);
      void grafo.current?.ctx.close();
    },
    [],
  );

  // pré-visualização: o filtro vai por CSSOM (a CSP não permite atributo style), e o ganho pelo nó de áudio quando ele existe
  useEffect(() => {
    const v = vid.current;
    if (!v) return;
    v.style.setProperty("filter", filtroCss(a));
    v.playbackRate = a.velocidade;
    if (grafo.current) grafo.current.ganho.gain.value = a.volume;
    else v.volume = a.volume;
    sujo.current = true;
  }, [a, cues, queimar]);

  // prévia final: o mesmo desenho da exportação (recorte, zoom, título e legendas), num quadro menor
  useEffect(() => {
    if (!src || !dur || !precisaPrevia) return;
    let id = 0;
    let ultimo = -1;
    const laco = () => {
      const v = vid.current;
      const c = cv.current;
      if (v && c && v.videoWidth && !exportando.current && (sujo.current || !v.paused || v.currentTime !== ultimo)) {
        const [fw, fh] = tamanhoFinal(v.videoWidth, v.videoHeight, aRef.current);
        const k = Math.min(1, 720 / Math.max(fw, fh));
        const w = Math.max(2, Math.round((fw * k) / 2) * 2);
        const h = Math.max(2, Math.round((fh * k) / 2) * 2);
        if (c.width !== w) c.width = w;
        if (c.height !== h) c.height = h;
        const g = c.getContext("2d");
        if (g) desenhar(g, v, w, h, aRef.current, v.currentTime, cuesRef.current);
        ultimo = v.currentTime;
        sujo.current = false;
      }
      id = requestAnimationFrame(laco);
    };
    id = requestAnimationFrame(laco);
    return () => cancelAnimationFrame(id);
  }, [src, dur, precisaPrevia]);

  const set = (p: Partial<AjustesVideo>) => setA((x) => limparVideo({ ...x, ...p }, dur));

  const aoCarregar = () => {
    const v = vid.current;
    if (!v) return;
    if (v.duration === Infinity) {
      // WebM gravado pelo navegador (como o que este editor exporta) vem sem a duração no cabeçalho: ir ao fim faz o navegador descobri-la
      const achou = () => {
        if (!Number.isFinite(v.duration)) return;
        v.removeEventListener("timeupdate", achou);
        v.currentTime = 0;
        aoCarregar();
      };
      v.addEventListener("timeupdate", achou);
      v.currentTime = 1e101;
      return;
    }
    const d = Number.isFinite(v.duration) ? v.duration : 0;
    if (!d) return setMsg("Não consegui descobrir a duração desse vídeo.");
    if (d > VIDEO_MAX_S) {
      setMsg(`Vídeo longo demais (limite de ${VIDEO_MAX_S / 60} minutos).`);
      return setSrc(null);
    }
    setDur(d);
    setA(AJUSTES_VIDEO_PADRAO(d));
    setMsg(`${nome}: ${fmtTempo(d)}, ${v.videoWidth}×${v.videoHeight}.`);
  };

  const preview = () => {
    const v = vid.current;
    if (!v) return;
    if (v.currentTime < a.ini || v.currentTime >= a.fim) v.currentTime = a.ini;
    void v.play();
  };

  // no ensaio, para sozinho no fim do trecho escolhido
  const aoTempo = () => {
    const v = vid.current;
    if (v && prog === null && !v.paused && v.currentTime >= aRef.current.fim) v.pause();
  };

  const quadro = () => {
    const v = vid.current;
    const c = cv.current;
    if (!v || !c || !v.videoWidth) return;
    const [w, h] = tamanhoFinal(v.videoWidth, v.videoHeight, aRef.current);
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    if (!g) return;
    desenhar(g, v, w, h, aRef.current, v.currentTime, cuesRef.current);
    sujo.current = true;
    c.toBlob((b) => {
      if (!b) return;
      const url = URL.createObjectURL(b);
      const l = document.createElement("a");
      l.href = url;
      l.download = "maximus-quadro.png";
      l.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  };

  const exportar = async () => {
    const v = vid.current;
    const c = cv.current;
    if (!v || !c || !dur) return;
    const mime = escolherMime((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m));
    if (!mime) return setMsg("Este navegador não grava vídeo. Use o Chrome, o Edge ou o Firefox atualizados.");
    const ajustes = limparVideo(aRef.current, dur);
    const [w, h] = tamanhoFinal(v.videoWidth, v.videoHeight, ajustes);
    const legendas = cuesRef.current;
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    if (!g) return;
    cancelar.current = false;
    exportando.current = true;
    setSaida(null);
    setProg(0);
    setMsg("Exportando em tempo real. Deixe esta aba aberta.");
    v.pause();
    try {
      // áudio: o elemento passa por um nó de ganho que alimenta a gravação (e, depois, os alto-falantes)
      if (!grafo.current) {
        const ctx = new AudioContext();
        const origem = ctx.createMediaElementSource(v);
        const ganho = ctx.createGain();
        const saidaAudio = ctx.createMediaStreamDestination();
        origem.connect(ganho);
        ganho.connect(saidaAudio);
        grafo.current = { ctx, ganho, saida: saidaAudio };
      }
      const gr = grafo.current;
      await gr.ctx.resume();
      gr.ganho.gain.value = ajustes.volume;
      try {
        gr.ganho.disconnect(gr.ctx.destination); // exportação silenciosa
      } catch {
        /* ainda não estava ligado */
      }
      const stream = c.captureStream(30);
      gr.saida.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 });
      const partes: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && partes.push(e.data);
      const fim = new Promise<void>((ok) => (rec.onstop = () => ok()));

      await buscar(v, ajustes.ini);
      v.playbackRate = ajustes.velocidade;
      desenhar(g, v, w, h, ajustes, ajustes.ini, legendas);
      rec.start(250);
      await v.play();
      await new Promise<void>((ok) => {
        const passo = () => {
          if (cancelar.current || v.ended || v.paused || v.currentTime >= ajustes.fim - 0.02) return ok();
          desenhar(g, v, w, h, ajustes, v.currentTime, legendas);
          setProg(Math.min(1, (v.currentTime - ajustes.ini) / Math.max(0.1, ajustes.fim - ajustes.ini)));
          requestAnimationFrame(passo);
        };
        requestAnimationFrame(passo);
      });
      v.pause();
      if (rec.state !== "inactive") rec.stop();
      await fim;
      stream.getTracks().forEach((t) => t.stop());
      gr.ganho.connect(gr.ctx.destination); // volta a ouvir na pré-visualização
      if (cancelar.current) {
        setMsg("Exportação cancelada.");
      } else {
        const blob = new Blob(partes, { type: mime.split(";")[0] });
        if (urlSaida.current) URL.revokeObjectURL(urlSaida.current);
        const url = URL.createObjectURL(blob);
        urlSaida.current = url;
        setSaida({ url, ext: mime.startsWith("video/mp4") ? "mp4" : "webm" });
        setMsg(`Pronto: ${(blob.size / 1048576).toFixed(1)} MB.`);
      }
    } catch {
      setMsg("Não consegui exportar esse vídeo.");
    } finally {
      exportando.current = false;
      sujo.current = true;
      setProg(null);
      v.playbackRate = aRef.current.velocidade;
    }
  };

  const espalhar = () => {
    const linhas = dividirEmLegendas(textoLeg, 42);
    if (!linhas.length) return setMsg("Escreva o texto das legendas, uma frase por linha.");
    const c = distribuir(linhas, a.ini, a.fim);
    setCues(c);
    setMsg(`${c.length} legendas espalhadas entre ${fmtTempo(a.ini)} e ${fmtTempo(a.fim)}. Ajuste os tempos abaixo, se quiser.`);
  };
  const importarSrt = async (f: File) => {
    if (f.size > SRT_MAX_CHARS) return setMsg("Arquivo de legendas grande demais (limite de 200 KB).");
    const c = lerSrt(await f.text()).filter((x) => x.ini < (dur || Infinity));
    if (!c.length) return setMsg("Não encontrei legendas nesse arquivo. Use o formato SRT.");
    setCues(c);
    setTextoLeg(c.map((x) => x.texto).join("\n"));
    setMsg(`${c.length} legendas importadas.`);
  };
  const baixarSrt = () => {
    const url = URL.createObjectURL(new Blob([escreverSrt(cues)], { type: "text/plain;charset=utf-8" }));
    const l = document.createElement("a");
    l.href = url;
    l.download = "maximus-legendas.srt";
    l.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const editarCue = (i: number, p: Partial<Cue>) => setCues((cs) => cs.map((c, j) => (j === i ? limparCueEditavel({ ...c, ...p }) : c)));

  const passo = Math.max(0.05, dur / 500);
  const legendasUI = (
  <div className="legendas">
    <label className="field wide">
      <span>Legendas: uma frase por linha (frases longas são divididas sozinhas)</span>
      <textarea rows={4} maxLength={6000} value={textoLeg} placeholder="Cole aqui o roteiro da Fábrica ou escreva as falas" onChange={(e) => setTextoLeg(e.target.value.slice(0, 6000))} />
    </label>
    <div className="row">
      <button type="button" className="ask" onClick={espalhar} disabled={prog !== null || !dur}>
        Espalhar no trecho
      </button>
      <label className="ask arquivo">
        Importar SRT
        <input
          type="file"
          accept=".srt,text/plain"
          className="sr"
          aria-label="Importar arquivo de legendas SRT"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importarSrt(f);
            e.target.value = "";
          }}
        />
      </label>
      <button type="button" className="ask" onClick={baixarSrt} disabled={!cues.length}>
        Baixar SRT
      </button>
      <button type="button" className="ask" onClick={() => setCues([])} disabled={!cues.length}>
        Limpar legendas
      </button>
    </div>
    <label className="marca">
      <input type="checkbox" checked={queimar} onChange={(e) => setQueimar(e.target.checked)} /> Gravar as legendas no vídeo
    </label>
    {cues.length > 0 && (
      <ol className="cues" aria-label="Legendas criadas">
        {cues.map((c, i) => (
          <li key={i}>
            <input type="number" aria-label={`Início da legenda ${i + 1}, em segundos`} min={0} max={dur} step={0.1} value={Number(c.ini.toFixed(2))} onChange={(e) => editarCue(i, { ini: Number(e.target.value) })} />
            <input type="number" aria-label={`Fim da legenda ${i + 1}, em segundos`} min={0} max={dur} step={0.1} value={Number(c.fim.toFixed(2))} onChange={(e) => editarCue(i, { fim: Number(e.target.value) })} />
            <input type="text" aria-label={`Texto da legenda ${i + 1}`} maxLength={120} value={c.texto} onChange={(e) => editarCue(i, { texto: e.target.value })} />
          </li>
        ))}
      </ol>
    )}
  </div>
  );

  return (
    <div className="inst midia-ed">
      <p className="lead">Abra um vídeo, corte o trecho, ajuste cor, velocidade e título e exporte. O arquivo fica no seu navegador; nada é enviado.</p>
      <div className="row">
        <label className="ask arquivo">
          Abrir vídeo
          <input
            type="file"
            accept="video/*"
            className="sr"
            aria-label="Abrir arquivo de vídeo"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) trocarFonte(f, f.name.slice(0, 60));
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <div className="tela-video">
        {src ? <video ref={vid} src={src} controls playsInline preload="metadata" onLoadedMetadata={aoCarregar} onTimeUpdate={aoTempo} onError={() => setMsg("Este navegador não consegue abrir esse formato de vídeo.")} aria-label={`Pré-visualização de ${nome}`} /> : <p className="vazio-video">Nenhum vídeo aberto.</p>}
        {src && a.titulo && !precisaPrevia && <div className={`titulo-video ${a.posTitulo}`}>{a.titulo}</div>}
      </div>
      <canvas ref={cv} className={src && dur > 0 && precisaPrevia ? "previa-final" : "sr"} {...(src && dur > 0 && precisaPrevia ? { role: "img", "aria-label": "Prévia final, com enquadramento, título e legendas" } : { "aria-hidden": true })} />
      {msg && (
        <p className="note" role="status">
          {msg}
        </p>
      )}
      {src && dur > 0 && (
        <>
          <div className="form">
            <label className="field">
              <span>Início {fmtTempo(a.ini)}</span>
              <input type="range" min={0} max={dur} step={passo} value={a.ini} onChange={(e) => set({ ini: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Fim {fmtTempo(a.fim)}</span>
              <input type="range" min={0} max={dur} step={passo} value={a.fim} onChange={(e) => set({ fim: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Velocidade {a.velocidade.toFixed(2)}x</span>
              <input type="range" min={0.5} max={2} step={0.05} value={a.velocidade} onChange={(e) => set({ velocidade: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Volume {Math.round(a.volume * 100)}%</span>
              <input type="range" min={0} max={1} step={0.05} value={a.volume} onChange={(e) => set({ volume: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Brilho {Math.round(a.brilho * 100)}%</span>
              <input type="range" min={0.5} max={1.5} step={0.05} value={a.brilho} onChange={(e) => set({ brilho: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Contraste {Math.round(a.contraste * 100)}%</span>
              <input type="range" min={0.5} max={1.5} step={0.05} value={a.contraste} onChange={(e) => set({ contraste: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Saturação {Math.round(a.saturacao * 100)}%</span>
              <input type="range" min={0} max={2} step={0.05} value={a.saturacao} onChange={(e) => set({ saturacao: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Estilo</span>
              <select value={a.filtro} onChange={(e) => set({ filtro: e.target.value as FiltroVideo })}>
                {FILTROS_VIDEO.map((f) => (
                  <option key={f} value={f}>
                    {NOME_FILTRO[f]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Entrada suave {a.fadeIn.toFixed(1)} s</span>
              <input type="range" min={0} max={Math.max(0.1, (a.fim - a.ini) / 2)} step={0.1} value={a.fadeIn} onChange={(e) => set({ fadeIn: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Saída suave {a.fadeOut.toFixed(1)} s</span>
              <input type="range" min={0} max={Math.max(0.1, (a.fim - a.ini) / 2)} step={0.1} value={a.fadeOut} onChange={(e) => set({ fadeOut: Number(e.target.value) })} />
            </label>
            <label className="field wide">
              <span>Título sobre o vídeo</span>
              <input type="text" maxLength={TITULO_MAX} value={a.titulo} placeholder="Opcional" onChange={(e) => set({ titulo: e.target.value })} />
            </label>
            <label className="field">
              <span>Posição do título</span>
              <select value={a.posTitulo} onChange={(e) => set({ posTitulo: e.target.value as PosTitulo })}>
                {POS_TITULO.map((p) => (
                  <option key={p} value={p}>
                    {p === "topo" ? "No topo" : p === "centro" ? "No centro" : "Embaixo"}
                  </option>
                ))}
              </select>
            </label>
            <label className="field wide">
              <span>Formato do vídeo final</span>
              <select value={a.formato} onChange={(e) => set({ formato: e.target.value as FormatoVideo })}>
                {FORMATOS_VIDEO.map((f) => (
                  <option key={f} value={f}>
                    {NOME_FORMATO[f]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Zoom {a.zoom.toFixed(2)}x</span>
              <input type="range" min={1} max={3} step={0.05} value={a.zoom} onChange={(e) => set({ zoom: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Enquadrar na horizontal {Math.round(a.focoX * 100)}%</span>
              <input type="range" min={0} max={1} step={0.01} value={a.focoX} onChange={(e) => set({ focoX: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Enquadrar na vertical {Math.round(a.focoY * 100)}%</span>
              <input type="range" min={0} max={1} step={0.01} value={a.focoY} onChange={(e) => set({ focoY: Number(e.target.value) })} />
            </label>
          </div>
          {legendasUI}
          <div className="row">
            <button type="button" className="ask" onClick={preview} disabled={prog !== null}>
              Ver o trecho
            </button>
            <button type="button" className="ask" onClick={quadro} disabled={prog !== null}>
              Salvar quadro (PNG)
            </button>
            {prog === null ? (
              <button type="button" className="ask" onClick={() => void exportar()}>
                Exportar vídeo
              </button>
            ) : (
              <button type="button" className="ask" onClick={() => (cancelar.current = true)}>
                Cancelar
              </button>
            )}
          </div>
          {prog !== null && <progress className="mini" max={1} value={prog} aria-label="Progresso da exportação" />}
          {saida && (
            <div className="saida-video">
              <video src={saida.url} controls playsInline aria-label="Vídeo exportado" />
              <a className="ask" href={saida.url} download={`maximus-video.${saida.ext}`}>
                Baixar vídeo ({saida.ext.toUpperCase()})
              </a>
            </div>
          )}
        </>
      )}
      {!(src && dur > 0) && legendasUI}
    </div>
  );
}

/** Edição de uma legenda: não some enquanto a pessoa digita (campo vazio é aceito); o desenho só usa legendas válidas. */
function limparCueEditavel(c: Cue): Cue {
  // eslint-disable-next-line no-control-regex
  return { ini: Math.max(0, Number.isFinite(c.ini) ? c.ini : 0), fim: Math.max(0, Number.isFinite(c.fim) ? c.fim : 0), texto: c.texto.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 120) };
}

function buscar(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((ok) => {
    if (Math.abs(v.currentTime - t) < 0.02) return ok();
    const f = () => {
      v.removeEventListener("seeked", f);
      ok();
    };
    v.addEventListener("seeked", f);
    v.currentTime = t;
  });
}

/** Um quadro do vídeo no canvas de exportação: recorte (formato, zoom, foco), estilo, fade, título e legenda. Título e legenda são desenhados como texto. */
function desenhar(g: CanvasRenderingContext2D, v: HTMLVideoElement, w: number, h: number, a: AjustesVideo, t: number, cues: readonly Cue[]) {
  const [sx, sy, sw, sh] = recorteDaFonte(v.videoWidth, v.videoHeight, a);
  g.filter = filtroCss(a);
  if (sw > 0 && sh > 0) g.drawImage(v, sx, sy, sw, sh, 0, 0, w, h);
  g.filter = "none";
  const f = opacidadeFade(t, a);
  if (f > 0) {
    g.fillStyle = `rgba(0, 0, 0, ${f.toFixed(3)})`;
    g.fillRect(0, 0, w, h);
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  if (a.titulo) {
    const tam = Math.round(Math.min(w, h * 0.9) * 0.07);
    g.font = `600 ${tam}px "IBM Plex Sans", system-ui, sans-serif`;
    const y = a.posTitulo === "topo" ? h * 0.12 : a.posTitulo === "centro" ? h * 0.5 : h * 0.88;
    g.lineWidth = Math.max(3, tam / 8);
    g.strokeStyle = "rgba(0, 0, 0, 0.75)";
    g.strokeText(a.titulo, w / 2, y, w * 0.92);
    g.fillStyle = "#f4f0e8";
    g.fillText(a.titulo, w / 2, y, w * 0.92);
  }
  const c = cueNoTempo(cues, t);
  if (c) {
    const tam = Math.round(Math.min(w, h * 0.9) * 0.056);
    g.font = `600 ${tam}px "IBM Plex Sans", system-ui, sans-serif`;
    const maxL = w * 0.86;
    // quebra pelas medidas reais da fonte; a estimativa por caracteres só serve de ponto de partida
    let linhas = quebrarLinhas(c.texto, Math.max(8, Math.floor(maxL / (tam * 0.52))));
    while (linhas.length > 1 && linhas.some((l) => g.measureText(l).width > maxL)) linhas = quebrarLinhas(c.texto, Math.max(6, Math.floor(Math.max(...linhas.map((l) => l.length)) * 0.85)));
    linhas = linhas.slice(0, 4);
    const alt = tam * 1.28;
    const fundo = a.titulo && a.posTitulo === "base" ? 0.8 : 0.93;
    const topo = h * fundo - alt * linhas.length;
    const larg = Math.min(w * 0.94, Math.max(...linhas.map((l) => g.measureText(l).width)) + tam * 0.9);
    g.fillStyle = "rgba(0, 0, 0, 0.58)";
    g.fillRect((w - larg) / 2, topo - tam * 0.2, larg, alt * linhas.length + tam * 0.4);
    g.fillStyle = "#fffdf6";
    linhas.forEach((l, i) => g.fillText(l, w / 2, topo + alt * (i + 0.5), maxL));
  }
}
