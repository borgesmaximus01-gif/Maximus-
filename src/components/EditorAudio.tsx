"use client";

import { useEffect, useRef, useState } from "react";
import { AJUSTES_AUDIO_PADRAO, AUDIO_MAX_BYTES, AUDIO_MAX_S, FILTROS_AUDIO, codificarWav, fmtTempo, limparAudio, picos, type AjustesAudio, type FiltroAudio } from "@/lib/audio";
import { canaisDe, renderizarAudio } from "@/lib/audioproc";

const NOME_FILTRO: Record<FiltroAudio, string> = { nenhum: "Sem filtro", voz: "Voz clara", graves: "Mais graves", agudos: "Mais agudos", telefone: "Telefone" };

/** Ferramenta de áudio: abre ou grava, corta, ajusta e baixa em WAV. Tudo no navegador; nada é enviado a servidor. */
export default function EditorAudio() {
  const [buf, setBuf] = useState<AudioBuffer | null>(null);
  const [nome, setNome] = useState("");
  const [a, setA] = useState<AjustesAudio>(AJUSTES_AUDIO_PADRAO(0));
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [tocando, setTocando] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [wavUrl, setWavUrl] = useState<string | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const ac = useRef<AudioContext | null>(null);
  const fonte = useRef<AudioBufferSourceNode | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const urlRef = useRef<string | null>(null);

  const contexto = () => (ac.current ??= new AudioContext());

  useEffect(
    () => () => {
      fonte.current?.stop();
      rec.current?.stream.getTracks().forEach((t) => t.stop());
      void ac.current?.close();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const carregar = async (dados: ArrayBuffer, rotulo: string) => {
    try {
      const b = await contexto().decodeAudioData(dados);
      if (b.duration > AUDIO_MAX_S) return setMsg(`Áudio longo demais (limite de ${AUDIO_MAX_S / 60} minutos).`);
      setBuf(b);
      setNome(rotulo);
      setA(AJUSTES_AUDIO_PADRAO(b.duration));
      setWavUrl(null);
      setMsg(`${rotulo}: ${fmtTempo(b.duration)}, ${b.numberOfChannels === 1 ? "mono" : "estéreo"}, ${Math.round(b.sampleRate / 100) / 10} kHz.`);
    } catch {
      setMsg("Não consegui ler esse áudio. Tente WAV, MP3, OGG ou M4A.");
    }
  };

  const abrir = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > AUDIO_MAX_BYTES) return setMsg("Arquivo grande demais (limite de 60 MB).");
    await carregar(await f.arrayBuffer(), f.name.slice(0, 60));
  };

  const gravar = async () => {
    if (gravando) {
      rec.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      const partes: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && partes.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setGravando(false);
        await carregar(await new Blob(partes).arrayBuffer(), "Gravação");
      };
      rec.current = r;
      r.start();
      setGravando(true);
      setMsg("Gravando… clique de novo para parar.");
    } catch {
      setMsg("Não consegui acessar o microfone. Libere a permissão no navegador.");
    }
  };

  const set = (p: Partial<AjustesAudio>) => buf && setA((x) => limparAudio({ ...x, ...p }, buf.duration));

  // forma de onda com o trecho escolhido em destaque
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const g = c.getContext("2d");
    if (!g) return;
    const W = c.width;
    const H = c.height;
    g.clearRect(0, 0, W, H);
    g.fillStyle = "#08090d";
    g.fillRect(0, 0, W, H);
    if (!buf) return;
    const p = picos(buf.getChannelData(0), W / 3);
    const x0 = (a.ini / buf.duration) * W;
    const x1 = (a.fim / buf.duration) * W;
    g.fillStyle = "rgba(58, 99, 232, 0.22)";
    g.fillRect(x0, 0, Math.max(2, x1 - x0), H);
    for (let i = 0; i < p.length; i++) {
      const x = i * 3;
      const dentro = x >= x0 && x <= x1;
      g.fillStyle = dentro ? "#e6bb5a" : "rgba(163, 158, 147, 0.5)";
      const h = Math.max(1, p[i] * (H - 8));
      g.fillRect(x, (H - h) / 2, 2, h);
    }
  }, [buf, a.ini, a.fim]);

  const parar = () => {
    try {
      fonte.current?.stop();
    } catch {
      /* já parado */
    }
    fonte.current = null;
    setTocando(false);
  };

  const ouvir = async () => {
    if (!buf) return;
    if (tocando) return parar();
    setOcupado(true);
    try {
      const pronto = await renderizarAudio(buf, a);
      const c = contexto();
      await c.resume();
      const s = c.createBufferSource();
      s.buffer = pronto;
      s.connect(c.destination);
      s.onended = () => setTocando(false);
      s.start();
      fonte.current = s;
      setTocando(true);
    } catch {
      setMsg("Não consegui processar o áudio.");
    } finally {
      setOcupado(false);
    }
  };

  const baixar = async () => {
    if (!buf) return;
    setOcupado(true);
    try {
      const pronto = await renderizarAudio(buf, a);
      const wav = codificarWav(canaisDe(pronto), pronto.sampleRate);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = URL.createObjectURL(new Blob([wav as BlobPart], { type: "audio/wav" }));
      urlRef.current = url;
      setWavUrl(url);
      setMsg(`WAV pronto: ${fmtTempo(pronto.duration)}, ${(wav.length / 1048576).toFixed(1)} MB.`);
    } catch {
      setMsg("Não consegui gerar o arquivo.");
    } finally {
      setOcupado(false);
    }
  };

  const dur = buf?.duration ?? 0;
  const passo = Math.max(0.01, dur / 500);
  return (
    <div className="inst midia-ed">
      <p className="lead">Abra um arquivo ou grave pelo microfone, corte o trecho, ajuste e baixe em WAV. Nada sai do seu navegador.</p>
      <div className="row">
        <label className="ask arquivo">
          Abrir áudio
          <input type="file" accept="audio/*" className="sr" aria-label="Abrir arquivo de áudio" onChange={(e) => void abrir(e.target.files?.[0]).then(() => (e.target.value = ""))} />
        </label>
        <button type="button" className={`ask ${gravando ? "gravando" : ""}`} onClick={() => void gravar()} aria-pressed={gravando}>
          {gravando ? "Parar gravação" : "Gravar"}
        </button>
      </div>
      <canvas ref={cv} width={420} height={96} className="onda" role="img" aria-label={buf ? `Forma de onda de ${nome}, trecho de ${fmtTempo(a.ini)} a ${fmtTempo(a.fim)}` : "Forma de onda (nenhum áudio aberto)"} />
      {msg && (
        <p className="note" role="status">
          {msg}
        </p>
      )}
      {buf && (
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
              <span>Volume {Math.round(a.ganho * 100)}%</span>
              <input type="range" min={0} max={3} step={0.05} value={a.ganho} onChange={(e) => set({ ganho: Number(e.target.value) })} />
            </label>
            <label className="field">
              <span>Velocidade {a.velocidade.toFixed(2)}x</span>
              <input type="range" min={0.5} max={2} step={0.05} value={a.velocidade} onChange={(e) => set({ velocidade: Number(e.target.value) })} />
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
              <span>Filtro</span>
              <select value={a.filtro} onChange={(e) => set({ filtro: e.target.value as FiltroAudio })}>
                {FILTROS_AUDIO.map((f) => (
                  <option key={f} value={f}>
                    {NOME_FILTRO[f]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="row">
            <label className="check-inline">
              <input type="checkbox" checked={a.reverso} onChange={(e) => set({ reverso: e.target.checked })} /> Tocar ao contrário
            </label>
            <label className="check-inline">
              <input type="checkbox" checked={a.normalizar} onChange={(e) => set({ normalizar: e.target.checked })} /> Normalizar volume
            </label>
          </div>
          <div className="row">
            <button type="button" className="ask" onClick={() => void ouvir()} disabled={ocupado}>
              {tocando ? "Parar" : "Ouvir o resultado"}
            </button>
            <button type="button" className="ask" onClick={() => void baixar()} disabled={ocupado}>
              Preparar WAV
            </button>
            {wavUrl && (
              <a className="ask" href={wavUrl} download="maximus-audio.wav">
                Baixar WAV
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
}
