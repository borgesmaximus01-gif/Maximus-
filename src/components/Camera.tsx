"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { GestureRecognizer } from "@mediapipe/tasks-vision";

/**
 * Modo câmera: a webcam do computador vira um controle por gestos.
 * - Indicador aponta: move o cursor dourado pela tela.
 * - Pinça (polegar + indicador): clica onde o cursor está (modo Cursor) ou desenha no ar (modo Desenhar).
 * - Mão em "V": apaga o desenho.  Punho fechado: pausa o cursor.
 * Tudo roda no navegador (MediaPipe em WebAssembly servido pelo próprio site). Nenhuma imagem sai do computador.
 */

type Fase = "parado" | "carregando" | "ativo" | "erro";
type Modo = "cursor" | "desenho";
const GESTO: Record<string, string> = {
  Open_Palm: "mão aberta",
  Closed_Fist: "punho fechado",
  Pointing_Up: "apontando",
  Thumb_Up: "polegar para cima",
  Thumb_Down: "polegar para baixo",
  Victory: "sinal de V",
  ILoveYou: "te amo (libras)",
  None: "—",
};
const LIGACOES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

export default function Camera() {
  const [fase, setFase] = useState<Fase>("parado");
  const [modo, setModo] = useState<Modo>("cursor");
  const [msg, setMsg] = useState("");
  const [gesto, setGesto] = useState("—");
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const maoCv = useRef<HTMLCanvasElement>(null);
  const tintaCv = useRef<HTMLCanvasElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const rec = useRef<GestureRecognizer | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const raf = useRef(0);
  const modoRef = useRef<Modo>("cursor");
  modoRef.current = modo;

  useEffect(() => setAlvo(document.body), []);

  const parar = useCallback(() => {
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    rec.current?.close();
    rec.current = null;
    setFase("parado");
    setGesto("—");
  }, []);
  useEffect(() => parar, [parar]);

  const limpar = () => {
    const c = tintaCv.current;
    c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
  };

  const ligar = async () => {
    setFase("carregando");
    setMsg("Pedindo acesso à câmera…");
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador não dá acesso à câmera.");
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: "user" }, audio: false });
      const v = video.current!;
      v.srcObject = stream.current;
      await v.play();
      setMsg("Carregando o leitor de mãos (fica no seu computador)…");
      const { FilesetResolver, GestureRecognizer } = await import("@mediapipe/tasks-vision");
      const fs = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      const criar = (delegate: "GPU" | "CPU") =>
        GestureRecognizer.createFromOptions(fs, { baseOptions: { modelAssetPath: "/mediapipe/gesture_recognizer.task", delegate }, runningMode: "VIDEO", numHands: 1 });
      rec.current = await criar("GPU").catch(() => criar("CPU"));
      setFase("ativo");
      setMsg("");
      laco();
    } catch (e) {
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      setFase("erro");
      const n = e instanceof Error ? e.name : "";
      setMsg(n === "NotAllowedError" ? "Acesso à câmera negado. Libere nas permissões do site e tente de novo." : n === "NotFoundError" ? "Nenhuma câmera encontrada." : `Não foi possível iniciar: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  /* laço de leitura: um quadro novo por vez, cursor suavizado */
  const laco = () => {
    const v = video.current!;
    const pos = { x: innerWidth / 2, y: innerHeight / 2 };
    let ultimo = -1;
    let pincando = false;
    let ultimoClique = 0;
    let anterior: { x: number; y: number } | null = null;
    let vDesde = 0;
    const passo = () => {
      raf.current = requestAnimationFrame(passo);
      const r = rec.current;
      if (!r || v.readyState < 2 || v.currentTime === ultimo) return;
      ultimo = v.currentTime;
      const res = r.recognizeForVideo(v, performance.now());
      const mc = maoCv.current!;
      if (mc.width !== innerWidth || mc.height !== innerHeight) {
        mc.width = innerWidth;
        mc.height = innerHeight;
        const tc = tintaCv.current!;
        const copia = tc.width ? tc.getContext("2d")!.getImageData(0, 0, tc.width, tc.height) : null;
        tc.width = innerWidth;
        tc.height = innerHeight;
        if (copia) tc.getContext("2d")!.putImageData(copia, 0, 0);
      }
      const g = mc.getContext("2d")!;
      g.clearRect(0, 0, mc.width, mc.height);
      const mao = res.landmarks[0];
      const nomeGesto = res.gestures[0]?.[0]?.categoryName ?? "None";
      setGesto(GESTO[nomeGesto] ?? nomeGesto);
      const c = cursor.current!;
      if (!mao) {
        c.dataset.on = "0";
        pincando = false;
        anterior = null;
        return;
      }
      // espelhado (como um espelho) e com margem: alcança a tela toda sem esticar o braço
      const map = (p: { x: number; y: number }) => ({ x: ((1 - p.x - 0.12) / 0.76) * innerWidth, y: ((p.y - 0.1) / 0.75) * innerHeight });
      g.strokeStyle = "rgba(230, 187, 90, 0.55)";
      g.lineWidth = 1.5;
      for (const [a, b] of LIGACOES) {
        const pa = map(mao[a]);
        const pb = map(mao[b]);
        g.beginPath();
        g.moveTo(pa.x, pa.y);
        g.lineTo(pb.x, pb.y);
        g.stroke();
      }
      g.fillStyle = "#f3e2b0";
      for (const p of mao) {
        const q = map(p);
        g.beginPath();
        g.arc(q.x, q.y, 2.4, 0, Math.PI * 2);
        g.fill();
      }
      const ponta = map(mao[8]);
      pos.x += (ponta.x - pos.x) * 0.4;
      pos.y += (ponta.y - pos.y) * 0.4;
      const tam = Math.hypot(mao[0].x - mao[9].x, mao[0].y - mao[9].y) || 0.1;
      const pinca = Math.hypot(mao[4].x - mao[8].x, mao[4].y - mao[8].y) / tam < 0.32;
      const pausa = nomeGesto === "Closed_Fist";
      c.dataset.on = pausa ? "0" : "1";
      c.dataset.pinca = pinca ? "1" : "0";
      c.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
      if (nomeGesto === "Victory") {
        if (!vDesde) vDesde = performance.now();
        else if (performance.now() - vDesde > 900) {
          limpar();
          vDesde = 0;
        }
      } else vDesde = 0;
      if (pausa) {
        pincando = false;
        anterior = null;
        return;
      }
      if (modoRef.current === "desenho") {
        const t = tintaCv.current!.getContext("2d")!;
        if (pinca) {
          if (anterior) {
            t.strokeStyle = "#e6bb5a";
            t.lineWidth = 4;
            t.lineCap = "round";
            t.shadowColor = "rgba(230, 187, 90, 0.8)";
            t.shadowBlur = 10;
            t.beginPath();
            t.moveTo(anterior.x, anterior.y);
            t.lineTo(pos.x, pos.y);
            t.stroke();
          }
          anterior = { x: pos.x, y: pos.y };
        } else anterior = null;
      } else if (pinca && !pincando && performance.now() - ultimoClique > 700) {
        ultimoClique = performance.now();
        const el = document.elementFromPoint(pos.x, pos.y);
        const botao = el?.closest<HTMLElement>("button, a, [role='tab'], [role='radio'], summary, label, input[type='checkbox']");
        if (botao && !botao.closest(".cam-painel")) botao.click();
      }
      pincando = pinca;
    };
    passo();
  };

  const ativo = fase === "ativo";
  return (
    <div className="panel cam-painel" role="tabpanel">
      <p className="lead">Mostre a mão para a câmera do computador. O MAXIMUS lê 21 pontos da sua mão e transforma o gesto em ação.</p>
      <div className="row">
        {fase === "ativo" || fase === "carregando" ? (
          <button className="ghost" onClick={parar}>
            Desligar câmera
          </button>
        ) : (
          <button className="ask" onClick={() => void ligar()}>
            Ligar câmera
          </button>
        )}
        <div className="seg-btns" role="radiogroup" aria-label="Modo dos gestos">
          {(["cursor", "desenho"] as const).map((m) => (
            <button key={m} role="radio" aria-checked={modo === m} className={modo === m ? "on" : ""} onClick={() => setModo(m)}>
              {m === "cursor" ? "Cursor" : "Desenhar no ar"}
            </button>
          ))}
        </div>
        <button className="ghost" onClick={limpar}>
          Apagar desenho
        </button>
      </div>
      {msg && (
        <p className={fase === "erro" ? "note erro" : "note"} role="status">
          {msg}
        </p>
      )}
      {ativo && (
        <p className="cam-gesto" role="status">
          Gesto: <b>{gesto}</b>
        </p>
      )}
      <ul className="cam-legenda">
        <li><b>Apontar</b> com o indicador move o cursor.</li>
        <li><b>Pinça</b> (polegar no indicador) clica, ou desenha no modo “Desenhar no ar”.</li>
        <li><b>V</b> com os dedos por um segundo apaga o desenho.</li>
        <li><b>Punho fechado</b> pausa o cursor.</li>
      </ul>
      <p className="note">Privacidade: o vídeo é lido no seu navegador e descartado a cada quadro. Nada é gravado nem enviado.</p>
      {alvo &&
        createPortal(
          <div className={`cam-tela ${fase === "parado" ? "off" : ""}`} aria-hidden="true">
            <video ref={video} playsInline muted />
            <canvas ref={tintaCv} className="tinta" />
            <canvas ref={maoCv} className="mao" />
            <div ref={cursor} className="cam-cursor" data-on="0">
              <i />
            </div>
          </div>,
          alvo,
        )}
    </div>
  );
}
