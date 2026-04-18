import { useMemo } from "react";

type Series = { x: number[]; y: number[] };

function extent(values: number[]): [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || min === max) {
    return [0, 1];
  }
  const pad = 0.05 * (max - min);
  return [min - pad, max + pad];
}

function toPath(s: Series, xMin: number, xMax: number, yMin: number, yMax: number, w: number, h: number): string {
  const n = Math.min(s.x.length, s.y.length);
  if (n <= 0) return "";
  const sx = (x: number) => ((x - xMin) / (xMax - xMin)) * w;
  const sy = (y: number) => h - ((y - yMin) / (yMax - yMin)) * h;
  let d = `M ${sx(s.x[0]).toFixed(2)} ${sy(s.y[0]).toFixed(2)}`;
  for (let i = 1; i < n; i++) {
    d += ` L ${sx(s.x[i]).toFixed(2)} ${sy(s.y[i]).toFixed(2)}`;
  }
  return d;
}

function Plot({
  title,
  baseline,
  edited,
  xLabel,
  yLabel,
}: {
  title: string;
  baseline: Series;
  edited: Series;
  xLabel: string;
  yLabel: string;
}) {
  const w = 320;
  const h = 160;
  const xRange = useMemo(() => extent([...baseline.x, ...edited.x]), [baseline, edited]);
  const yRange = useMemo(() => extent([...baseline.y, ...edited.y]), [baseline, edited]);

  const basePath = useMemo(
    () => toPath(baseline, xRange[0], xRange[1], yRange[0], yRange[1], w, h),
    [baseline, xRange, yRange],
  );
  const editPath = useMemo(
    () => toPath(edited, xRange[0], xRange[1], yRange[0], yRange[1], w, h),
    [edited, xRange, yRange],
  );

  // Axes at 0 if in range.
  const x0 = xRange[0] <= 0 && xRange[1] >= 0 ? ((0 - xRange[0]) / (xRange[1] - xRange[0])) * w : null;
  const y0 = yRange[0] <= 0 && yRange[1] >= 0 ? h - ((0 - yRange[0]) / (yRange[1] - yRange[0])) * h : null;

  return (
    <div className="plot">
      <div className="plot-title">{title}</div>
      <svg viewBox={`0 0 ${w} ${h}`} className="plot-svg" role="img" aria-label={title}>
        {x0 !== null && <line x1={x0} y1={0} x2={x0} y2={h} stroke="#2a2a2a" />}
        {y0 !== null && <line x1={0} y1={y0} x2={w} y2={y0} stroke="#2a2a2a" />}
        <path d={basePath} fill="none" stroke="#ffd166" strokeWidth={2} strokeDasharray="6 4" opacity={0.9} />
        <path d={editPath} fill="none" stroke="#3b6dff" strokeWidth={2.2} opacity={0.95} />
      </svg>
      <div className="plot-axes">
        <span>{xLabel}</span>
        <span>{yLabel}</span>
      </div>
      <div className="plot-legend">
        <span className="legend-item">
          <span className="swatch swatch-base" /> baseline
        </span>
        <span className="legend-item">
          <span className="swatch swatch-edit" /> edited
        </span>
      </div>
    </div>
  );
}

export function PolarPlots({
  baseline,
  edited,
}: {
  baseline: Record<string, number[]>;
  edited: Record<string, number[]>;
}) {
  const alphaB = baseline.alpha ?? [];
  const alphaE = edited.alpha ?? [];
  const clB = baseline.CL ?? [];
  const clE = edited.CL ?? [];
  const cdB = baseline.CD ?? [];
  const cdE = edited.CD ?? [];
  const cmB = baseline.CM ?? [];
  const cmE = edited.CM ?? [];

  return (
    <div className="plots">
      <Plot
        title="CL vs α"
        baseline={{ x: alphaB, y: clB }}
        edited={{ x: alphaE, y: clE }}
        xLabel="α (deg)"
        yLabel="CL"
      />
      <Plot
        title="CD vs α"
        baseline={{ x: alphaB, y: cdB }}
        edited={{ x: alphaE, y: cdE }}
        xLabel="α (deg)"
        yLabel="CD"
      />
      <Plot
        title="CM vs α"
        baseline={{ x: alphaB, y: cmB }}
        edited={{ x: alphaE, y: cmE }}
        xLabel="α (deg)"
        yLabel="CM"
      />
      <Plot
        title="CD vs CL (polar)"
        baseline={{ x: clB, y: cdB }}
        edited={{ x: clE, y: cdE }}
        xLabel="CL"
        yLabel="CD"
      />
    </div>
  );
}

