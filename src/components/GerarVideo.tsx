"use client";

import { useEffect, useRef, useState } from "react";
import { PROMPT_VID_MAX, SEGUNDOS_VALIDOS } from "@/lib/videoia";

type Etapa = { tipo: "livre" } | { tipo: "gerando"; texto: string; pct?: number } | { tipo: "erro"; msg: string } | { tipo: "pronto"; url: string };

const ESPERA_MAX_MS = 8 * 60_000;

/** Pede um vídeo ao servidor (que fala com o provedor) e acompanha a tarefa até ficar pronta. Nada é guardado no navegador. */
export default function GerarVideo({ pedido, onEditar }: { pedido?: { texto: string; n: number }; onEditar: (b: Blob) => void }) {
  const [prompt, setPrompt] = useState("");
  const [segundos, setSegundos] = useState<number>(4);
  const [etapa, setEtapa] = useState<Etapa>({ tipo: "livre" });
  const abortar = useRef<AbortController | null>(null);
  const urlRef = useRef<string | null>(null);
  const blobRef = useRef<Blob | null>(null);
  const ultimo = useRef(0);

  useEffect(
    () => () => {
      abortar.current?.abort();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const gerar = async (texto: string) => {
    abortar.current?.abort();
    const ctrl = new AbortController();
    abortar.current = ctrl;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setEtapa({ tipo: "gerando", texto: "Enviando o pedido…" });
    try {
      const r = await fetch("/api/video", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: texto.trim().slice(0, PROMPT_VID_MAX), segundos }), credentials: "same-origin", signal: ctrl.signal });
      const j = (await r.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!r.ok || !j.id) return setEtapa({ tipo: "erro", msg: j.error ?? "Não consegui criar o vídeo agora." });
      const inicio = Date.now();
      for (;;) {
        await new Promise((ok) => setTimeout(ok, 4000));
        if (ctrl.signal.aborted) return;
        if (Date.now() - inicio > ESPERA_MAX_MS) return setEtapa({ tipo: "erro", msg: "O vídeo está demorando demais. Tente de novo mais tarde." });
        const s = await fetch(`/api/video?id=${encodeURIComponent(j.id)}`, { credentials: "same-origin", signal: ctrl.signal });
        const e = (await s.json().catch(() => ({}))) as { estado?: string; progresso?: number; error?: string };
        if (!s.ok) return setEtapa({ tipo: "erro", msg: e.error ?? "Perdi o contato com o serviço de vídeo." });
        if (e.estado === "falhou") return setEtapa({ tipo: "erro", msg: "O serviço não conseguiu gerar esse vídeo. Tente descrever de outro jeito." });
        if (e.estado === "pronto") break;
        setEtapa({ tipo: "gerando", texto: e.estado === "fila" ? "Na fila do serviço…" : "Gerando o vídeo…", pct: e.progresso });
      }
      setEtapa({ tipo: "gerando", texto: "Baixando o vídeo…", pct: 100 });
      const f = await fetch(`/api/video/arquivo?id=${encodeURIComponent(j.id)}`, { credentials: "same-origin", signal: ctrl.signal });
      if (!f.ok || !/^video\/(mp4|webm)$/.test(f.headers.get("content-type") ?? "")) return setEtapa({ tipo: "erro", msg: "Não consegui baixar o vídeo pronto." });
      const blob = await f.blob();
      blobRef.current = blob;
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setEtapa({ tipo: "pronto", url });
    } catch {
      if (!ctrl.signal.aborted) setEtapa({ tipo: "erro", msg: "Sem conexão com o servidor." });
    }
  };

  // pedido vindo da barra de comando ("gere um vídeo de …")
  useEffect(() => {
    if (pedido && pedido.n !== ultimo.current) {
      ultimo.current = pedido.n;
      setPrompt(pedido.texto);
      void gerar(pedido.texto);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido]);

  const ocupado = etapa.tipo === "gerando";
  return (
    <div className="inst midia-ed">
      <p className="lead">Descreva a cena e a IA cria um vídeo curto. Leva de 1 a alguns minutos. Precisa de chave e de um modelo de vídeo configurados no servidor.</p>
      <label className="field wide">
        <span>O que acontece no vídeo</span>
        <textarea value={prompt} maxLength={PROMPT_VID_MAX} rows={3} placeholder="Ex.: um farol ao amanhecer, câmera lenta, ondas batendo nas pedras" onChange={(e) => setPrompt(e.target.value)} />
      </label>
      <div className="form">
        <label className="field">
          <span>Duração</span>
          <select value={segundos} onChange={(e) => setSegundos(Number(e.target.value))}>
            {SEGUNDOS_VALIDOS.map((s) => (
              <option key={s} value={s}>
                {s} segundos
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row">
        <button type="button" className="ask" disabled={ocupado || prompt.trim().length < 3} onClick={() => void gerar(prompt)}>
          Gerar vídeo
        </button>
        {ocupado && (
          <button type="button" className="ask" onClick={() => { abortar.current?.abort(); setEtapa({ tipo: "livre" }); }}>
            Cancelar
          </button>
        )}
      </div>
      {etapa.tipo === "gerando" && (
        <div role="status">
          <p className="note">{etapa.texto}</p>
          {etapa.pct !== undefined ? <progress className="mini" max={100} value={etapa.pct} aria-label="Progresso do vídeo" /> : <progress className="mini" aria-label="Aguardando o serviço" />}
        </div>
      )}
      {etapa.tipo === "erro" && (
        <p className="img-erro" role="alert">
          {etapa.msg}
        </p>
      )}
      {etapa.tipo === "pronto" && (
        <div className="saida-video">
          <video src={etapa.url} controls playsInline aria-label="Vídeo gerado por IA" />
          <div className="row">
            <a className="ask" href={etapa.url} download="maximus-video-ia">
              Baixar vídeo
            </a>
            <button type="button" className="ask" onClick={() => blobRef.current && onEditar(blobRef.current)}>
              Editar este vídeo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
