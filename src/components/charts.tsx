/**
 * Gráficos 2D em SVG puro: sem biblioteca, sem script de terceiros.
 * Cores vêm de classes CSS (var(--accent) etc.). Todo gráfico tem texto alternativo.
 */

type Part = { label: string; value: number; tone: 1 | 2 | 3 | 4 };

export function Donut({ parts, center, sub, label }: { parts: Part[]; center: string; sub?: string; label: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <figure className="chart donut">
      <svg viewBox="0 0 140 140" role="img" aria-label={label}>
        <title>{label}</title>
        <circle className="track" cx="70" cy="70" r={r} fill="none" strokeWidth="14" />
        {parts.map((p) => {
          const len = (p.value / total) * c;
          const el = (
            <circle
              key={p.label}
              className={`seg t${p.tone}`}
              cx="70"
              cy="70"
              r={r}
              fill="none"
              strokeWidth="14"
              strokeDasharray={`${Math.max(len - 1.5, 0)} ${c}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 70 70)"
            />
          );
          offset += len;
          return el;
        })}
        <text x="70" y={sub ? 68 : 74} textAnchor="middle" className="big">
          {center}
        </text>
        {sub && (
          <text x="70" y="86" textAnchor="middle" className="small">
            {sub}
          </text>
        )}
      </svg>
      <figcaption>
        <ul>
          {parts.map((p) => (
            <li key={p.label}>
              <i className={`sw t${p.tone}`} />
              {p.label} <b>{Math.round((p.value / total) * 100)}%</b>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}

export function Radar({ axes, max = 10, label }: { axes: { label: string; value: number }[]; max?: number; label: string }) {
  const n = axes.length;
  const R = 78;
  const pt = (i: number, v: number): [number, number] => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    const r = (v / max) * R;
    return [140 + Math.cos(a) * r, 106 + Math.sin(a) * r];
  };
  const poly = (v: (i: number) => number) => axes.map((_, i) => pt(i, v(i)).join(",")).join(" ");
  return (
    <svg className="chart radar" viewBox="0 0 280 212" role="img" aria-label={label}>
      <title>{label}</title>
      {[0.25, 0.5, 0.75, 1].map((k) => (
        <polygon key={k} className="grid" points={poly(() => max * k)} fill="none" />
      ))}
      {axes.map((_, i) => {
        const [x, y] = pt(i, max);
        return <line key={i} className="grid" x1="140" y1="106" x2={x} y2={y} />;
      })}
      <polygon className="area" points={poly((i) => axes[i].value)} />
      {axes.map((a, i) => {
        const [x, y] = pt(i, a.value);
        const [lx, ly] = pt(i, max * 1.2);
        return (
          <g key={a.label}>
            <circle className="dot" cx={x} cy={y} r="3" />
            <text x={lx} y={ly + 3} textAnchor={lx < 130 ? "end" : lx > 150 ? "start" : "middle"} className="small">
              {a.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

type Pt = { x: number; y: number };

export function LineChart({
  series,
  label,
  xLabel,
  yFmt = (v) => String(Math.round(v)),
  guide,
  height = 150,
}: {
  series: { name: string; pts: Pt[]; tone: 1 | 2 | 3 }[];
  label: string;
  xLabel: string;
  yFmt?: (v: number) => string;
  /** linha horizontal de referência (ex.: meta) */
  guide?: { y: number; label: string };
  height?: number;
}) {
  const W = 320;
  const H = height;
  const pad = { l: 44, r: 10, t: 10, b: 24 };
  const all = series.flatMap((s) => s.pts);
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y).concat(guide ? [guide.y] : []);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs) || 1;
  const y0 = Math.min(0, ...ys);
  const y1 = Math.max(...ys) || 1;
  const sx = (x: number) => pad.l + ((x - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const sy = (y: number) => H - pad.b - ((y - y0) / (y1 - y0 || 1)) * (H - pad.t - pad.b);
  const path = (pts: Pt[]) => pts.map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ");
  const ticks = [0, 0.5, 1].map((k) => y0 + (y1 - y0) * k);
  return (
    <figure className="chart line">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <title>{label}</title>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={pad.l} x2={W - pad.r} y1={sy(t)} y2={sy(t)} />
            <text className="small" x={pad.l - 6} y={sy(t) + 3} textAnchor="end">
              {yFmt(t)}
            </text>
          </g>
        ))}
        {guide && (
          <g>
            <line className="guide" x1={pad.l} x2={W - pad.r} y1={sy(guide.y)} y2={sy(guide.y)} />
            <text className="small gold" x={W - pad.r} y={sy(guide.y) - 4} textAnchor="end">
              {guide.label}
            </text>
          </g>
        )}
        {series.map((s, i) => (
          <g key={s.name}>
            {i === 0 && <path className={`fill t${s.tone}`} d={`${path(s.pts)} L${sx(s.pts[s.pts.length - 1].x)},${sy(y0)} L${sx(s.pts[0].x)},${sy(y0)} Z`} />}
            <path className={`ln t${s.tone}`} d={path(s.pts)} fill="none" />
          </g>
        ))}
        <text className="small" x={W / 2} y={H - 4} textAnchor="middle">
          {xLabel}
        </text>
      </svg>
      {series.length > 1 && (
        <figcaption>
          <ul>
            {series.map((s) => (
              <li key={s.name}>
                <i className={`sw t${s.tone}`} />
                {s.name}
              </li>
            ))}
          </ul>
        </figcaption>
      )}
    </figure>
  );
}

/** Anel de progresso (0 a 1). */
export function Ring({ value, size = 44, label, children }: { value: number; size?: number; label: string; children?: React.ReactNode }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <span className="ring" role="img" aria-label={label}>
      <svg viewBox="0 0 44 44" width={size} height={size} aria-hidden="true">
        <circle className="track" cx="22" cy="22" r={r} fill="none" strokeWidth="4" />
        <circle className="seg" cx="22" cy="22" r={r} fill="none" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${v * c} ${c}`} transform="rotate(-90 22 22)" />
      </svg>
      <span>{children}</span>
    </span>
  );
}

/** Pirâmide de níveis de evidência. */
export function EvidencePyramid() {
  const levels = [
    { t: "Revisão sistemática e meta-análise", w: 30 },
    { t: "Ensaio clínico randomizado", w: 48 },
    { t: "Estudo de coorte", w: 66 },
    { t: "Caso-controle e transversal", w: 84 },
    { t: "Opinião, relato de caso, anedota", w: 100 },
  ];
  return (
    <figure className="chart pyramid">
      <ol aria-label="Níveis de evidência, do mais confiável ao menos confiável">
        {levels.map((l, i) => (
          <li key={l.t} className={`lv${i}`}>
            <span>{l.t}</span>
          </li>
        ))}
      </ol>
      <figcaption>Mais alto, mais confiável (em geral). Um estudo bem feito de nível baixo pode valer mais que um mal feito de nível alto.</figcaption>
    </figure>
  );
}
