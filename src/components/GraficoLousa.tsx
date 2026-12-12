"use client";

import { useMemo } from "react";
import { amostrar, compilar, faixaY, type Grafico } from "@/lib/aula/grafico";

const L = 480;
const A = 300;
const M = { e: 34, d: 12, t: 12, b: 26 };
const ESTILOS = [
  { cor: "#e6bb5a", traco: "" },
  { cor: "#f2efe6", traco: "7 4" },
  { cor: "#9a968c", traco: "2 4" },
  { cor: "#c9a24a", traco: "10 3 2 3" },
];

const bonito = (v: number) => (Math.abs(v) < 1e-9 ? "0" : Number(v.toPrecision(3)).toString().replace(".", ","));
function passos(lo: number, hi: number, alvo = 5) {
  const bruto = (hi - lo) / alvo;
  const mag = Math.pow(10, Math.floor(Math.log10(bruto)));
  const f = bruto / mag;
  const p = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / p) * p; v <= hi + 1e-9; v += p) out.push(Math.abs(v) < 1e-9 ? 0 : v);
  return out;
}

/** Gráfico de funções da lousa, em SVG: curvas distintas por cor E por tracejado (não depende só de cor). */
export default function GraficoLousa({ g }: { g: Grafico }) {
  const d = useMemo(() => {
    const fs = g.curvas.map((c) => compilar(c.expr));
    if (fs.some((f) => !f)) return null;
    const y = g.y ?? faixaY(fs as ((x: number) => number)[], g.x);
    const sx = (v: number) => M.e + ((v - g.x[0]) / (g.x[1] - g.x[0])) * (L - M.e - M.d);
    const sy = (v: number) => A - M.b - ((v - y[0]) / (y[1] - y[0])) * (A - M.b - M.t);
    const caminhos = (fs as ((x: number) => number)[]).map((f) => amostrar(f, g.x, y).map((s) => s.map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join("")).join(" "));
    return { y, sx, sy, caminhos, tx: passos(g.x[0], g.x[1]), ty: passos(y[0], y[1]) };
  }, [g]);
  if (!d) return null;
  const x0 = Math.min(Math.max(d.sx(0), M.e), L - M.d);
  const y0 = Math.min(Math.max(d.sy(0), M.t), A - M.b);
  const descr = `Gráfico${g.titulo ? ` de ${g.titulo}` : ""}: ${g.curvas.map((c) => c.rotulo ?? c.expr).join("; ")}, x de ${bonito(g.x[0])} a ${bonito(g.x[1])}.`;
  return (
    <figure className="grafico-lousa">
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label={descr} width="100%">
        <rect x={M.e} y={M.t} width={L - M.e - M.d} height={A - M.b - M.t} fill="none" stroke="rgba(255,255,255,0.12)" />
        {d.tx.map((v) => <g key={`x${v}`}><line x1={d.sx(v)} x2={d.sx(v)} y1={M.t} y2={A - M.b} stroke="rgba(255,255,255,0.06)" /><text x={d.sx(v)} y={A - 8} textAnchor="middle" fontSize="11" fill="#b8b3a6">{bonito(v)}</text></g>)}
        {d.ty.map((v) => <g key={`y${v}`}><line y1={d.sy(v)} y2={d.sy(v)} x1={M.e} x2={L - M.d} stroke="rgba(255,255,255,0.06)" /><text y={d.sy(v) + 4} x={M.e - 5} textAnchor="end" fontSize="11" fill="#b8b3a6">{bonito(v)}</text></g>)}
        <line x1={M.e} x2={L - M.d} y1={y0} y2={y0} stroke="#f2efe6" strokeWidth="1.2" />
        <line y1={M.t} y2={A - M.b} x1={x0} x2={x0} stroke="#f2efe6" strokeWidth="1.2" />
        {d.caminhos.map((c, i) => <path key={i} d={c} fill="none" stroke={ESTILOS[i % 4].cor} strokeWidth="2.2" strokeDasharray={ESTILOS[i % 4].traco} strokeLinejoin="round" />)}
      </svg>
      <figcaption>
        {g.curvas.map((c, i) => (
          <span key={i} className="leg">
            <svg width="28" height="8" aria-hidden="true"><line x1="0" x2="28" y1="4" y2="4" stroke={ESTILOS[i % 4].cor} strokeWidth="2.2" strokeDasharray={ESTILOS[i % 4].traco} /></svg> {c.rotulo ?? c.expr}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
