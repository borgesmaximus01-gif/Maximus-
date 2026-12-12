"use client";

import { useEffect, useState } from "react";

/** Camada decorativa estilo JARVIS sobre o palco 3D: retículo giratório e telemetria discreta. Não captura cliques. */
export default function HudJarvis({ modo }: { modo: string }) {
  const [agora, setAgora] = useState("");
  const [ia, setIa] = useState(false);
  useEffect(() => {
    const f = () => setAgora(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    f();
    const ver = () => void import("@/lib/conselho").then((c) => setIa(c.temIA())).catch(() => setIa(false));
    ver();
    const t = setInterval(() => { f(); ver(); }, 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="hud-jarvis" aria-hidden="true">
      <svg className="hud-reticulo" viewBox="0 0 200 200">
        <circle cx="100" cy="100" r="96" fill="none" stroke="currentColor" strokeWidth="0.6" strokeDasharray="2 6" />
        <circle cx="100" cy="100" r="80" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="60 20 8 20" />
        {Array.from({ length: 36 }, (_, i) => (
          <line key={i} x1="100" y1="2" x2="100" y2={i % 3 === 0 ? 10 : 6} stroke="currentColor" strokeWidth="0.8" transform={`rotate(${i * 10} 100 100)`} />
        ))}
      </svg>
      <dl className="hud-telemetria">
        <div><dt>Núcleo</dt><dd>online</dd></div>
        <div><dt>Modo</dt><dd>{modo}</dd></div>
        <div><dt>IA</dt><dd className={ia ? "on" : ""}>{ia ? "ativa" : "desligada"}</dd></div>
        <div><dt>Hora</dt><dd>{agora}</dd></div>
      </dl>
    </div>
  );
}
