"use client";

import { useState } from "react";
import EditorAudio from "./EditorAudio";
import EditorVideo from "./EditorVideo";
import GerarVideo from "./GerarVideo";

type Aba = "editar" | "audio" | "gerar";
const ABAS: [Aba, string][] = [
  ["editar", "Editar vídeo"],
  ["audio", "Áudio"],
  ["gerar", "Gerar vídeo"],
];

/** Aba Mídia: três ferramentas num só lugar. As três ficam montadas para não perder o que você estava fazendo ao trocar. */
export default function Midia({ pedidoVideo, legendasPedido }: { pedidoVideo?: { texto: string; n: number }; legendasPedido?: { linhas: string[]; n: number } }) {
  const [aba, setAba] = useState<Aba>(pedidoVideo && !legendasPedido ? "gerar" : "editar");
  const [paraEditar, setParaEditar] = useState<{ blob: Blob; n: number } | null>(null);
  const [vistoPedido, setVistoPedido] = useState(pedidoVideo?.n ?? 0);
  if (pedidoVideo && pedidoVideo.n !== vistoPedido) {
    setVistoPedido(pedidoVideo.n);
    setAba("gerar");
  }
  return (
    <div className="panel midia">
      <div className="seg-btns" role="group" aria-label="Ferramenta de mídia">
        {ABAS.map(([id, nome]) => (
          <button key={id} type="button" className={aba === id ? "on" : ""} aria-pressed={aba === id} onClick={() => setAba(id)}>
            {nome}
          </button>
        ))}
      </div>
      <div hidden={aba !== "editar"}>
        <EditorVideo inicial={paraEditar?.blob} nonce={paraEditar?.n} legendasPedido={legendasPedido} />
      </div>
      <div hidden={aba !== "audio"}>
        <EditorAudio />
      </div>
      <div hidden={aba !== "gerar"}>
        <GerarVideo
          pedido={pedidoVideo}
          onEditar={(blob) => {
            setParaEditar((x) => ({ blob, n: (x?.n ?? 0) + 1 }));
            setAba("editar");
          }}
        />
      </div>
    </div>
  );
}
