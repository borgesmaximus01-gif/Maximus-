"use client";

import { useEffect, useRef, useState } from "react";
import { fmtTempo } from "@/lib/audio";
import {
  AJUSTES_VIDEO_PADRAO,
  FILTROS_VIDEO,
  NOME_FILTRO,
  POS_TITULO,
  TITULO_MAX,
  VIDEO_MAX_BYTES,
  VIDEO_MAX_S,
  escolherMime,
  filtroCss,
  limparVideo,
  opacidadeFade,
  tamanhoExport,
  type AjustesVideo,
  type FiltroVideo,
  type PosTitulo,
} from "@/lib/video";

type Grafo = { ctx: AudioContext; ganho: GainNode; saida: MediaStreamAudioDestinationNode };

/** Editor de vídeo no navegador: corta, muda velocidade, cor, título e fades, e exporta regravando o quadro (WebM ou MP4, conforme o navegador). */
export default function EditorVideo({ inicial, nonce }: { inicial?: Blob | null; nonce?: number }) {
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
  const aRef = useRef(a);
  aRef.current = a;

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
  }, [a]);

  const set = (p: Partial<AjustesVideo>) => setA((x) => limparVideo({ ...x, ...p }, dur));

  const aoCarregar = () => {
    const v = vid.current;
    if (!v) return;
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
    const [w, h] = tamanhoExport(v.videoWidth, v.videoHeight);
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    if (!g) return;
    desenhar(g, v, w, h, aRef.current, v.currentTime);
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
    const [w, h] = tamanhoExport(v.videoWidth, v.videoHeight);
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    if (!g) return;
    cancelar.current = false;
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
      desenhar(g, v, w, h, ajustes, ajustes.ini);
      rec.start(250);
      await v.play();
      await new Promise<void>((ok) => {
        const passo = () => {
          if (cancelar.current || v.ended || v.paused || v.currentTime >= ajustes.fim - 0.02) return ok();
          desenhar(g, v, w, h, ajustes, v.currentTime);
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
      setProg(null);
      v.playbackRate = aRef.current.velocidade;
    }
  };

  const passo = Math.max(0.05, dur / 500);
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
        {src && a.titulo && <div className={`titulo-video ${a.posTitulo}`}>{a.titulo}</div>}
      </div>
      <canvas ref={cv} className="sr" aria-hidden="true" />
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
          </div>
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
    </div>
  );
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

/** Um quadro do vídeo com estilo, fade e título, no canvas de exportação. O título é desenhado como texto. */
function desenhar(g: CanvasRenderingContext2D, v: HTMLVideoElement, w: number, h: number, a: AjustesVideo, t: number) {
  g.filter = filtroCss(a);
  g.drawImage(v, 0, 0, w, h);
  g.filter = "none";
  const f = opacidadeFade(t, a);
  if (f > 0) {
    g.fillStyle = `rgba(0, 0, 0, ${f.toFixed(3)})`;
    g.fillRect(0, 0, w, h);
  }
  if (a.titulo) {
    const tam = Math.round(h * 0.07);
    g.font = `600 ${tam}px "IBM Plex Sans", system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const y = a.posTitulo === "topo" ? h * 0.12 : a.posTitulo === "centro" ? h * 0.5 : h * 0.88;
    g.lineWidth = Math.max(3, tam / 8);
    g.strokeStyle = "rgba(0, 0, 0, 0.75)";
    g.lineJoin = "round";
    g.strokeText(a.titulo, w / 2, y, w * 0.92);
    g.fillStyle = "#f4f0e8";
    g.fillText(a.titulo, w / 2, y, w * 0.92);
  }
}
