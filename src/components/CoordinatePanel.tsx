import { useEffect, useMemo, useState } from "react";
import type { Airfoil } from "../spline/airfoil";
import { maxDeviationFromNaca, nacaThickness, sampleAirfoil } from "../spline/airfoil";
import { exportSeligCoords, formatSelig } from "../export/selig";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { PolarPlots } from "./PolarPlots";

interface Props {
  airfoil: Airfoil;
  samplesPerSurface: number;
  spacing: "cosine" | "uniform";
  zoom: number;
  showReference: boolean;
  onSamplesChange: (n: number) => void;
  onSpacingChange: (s: "cosine" | "uniform") => void;
  onTeGapChange: (gap: number) => void;
  onReset: () => void;
  onZoomChange: (z: number) => void;
  onResetView: () => void;
  onShowReferenceChange: (b: boolean) => void;
}

export function CoordinatePanel({
  airfoil,
  samplesPerSurface,
  spacing,
  zoom,
  showReference,
  onSamplesChange,
  onSpacingChange,
  onTeGapChange,
  onReset,
  onZoomChange,
  onResetView,
  onShowReferenceChange,
}: Props) {
  const coords = useMemo(
    () => exportSeligCoords(airfoil, { nPerSurface: samplesPerSurface, spacing }),
    [airfoil, samplesPerSurface, spacing],
  );
  const seligText = useMemo(() => formatSelig(coords), [coords]);

  const maxDevPct = useMemo(() => {
    const dense = sampleAirfoil(airfoil, 200, "cosine");
    return maxDeviationFromNaca(dense, 0.12) * 100;
  }, [airfoil]);

  const [autoCompute, setAutoCompute] = useState(false);
  const [isComputing, setIsComputing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [Re, setRe] = useState(1e6);
  const [alphaStart, setAlphaStart] = useState(-5);
  const [alphaEnd, setAlphaEnd] = useState(15);
  const [alphaStep, setAlphaStep] = useState(0.5);
  const [modelSize, setModelSize] = useState<"tiny" | "small" | "medium" | "large" | "xlarge">("large");

  const debouncedAirfoil = useDebouncedValue(airfoil, 250);
  const [polars, setPolars] = useState<null | {
    baseline: Record<string, number[]>;
    edited: Record<string, number[]>;
  }>(null);

  function referencePointsSelig(teGap: number): [number, number][] {
    // Build analytic NACA 0012 with a TE-gap cubic ramp to match the app's export convention.
    const n = 200;
    const upper: [number, number][] = [];
    const lower: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const beta = (i * Math.PI) / (n - 1);
      const x = 0.5 * (1 - Math.cos(beta));
      const y = nacaThickness(x, 0.12) + (teGap / 2) * (x * x * x);
      upper.push([x, y]);
      lower.push([x, -y]);
    }
    const upperRev = [...upper].reverse();
    const lowerNoDupLE = lower.slice(1);
    // Snap endpoints exactly.
    upperRev[0] = [1, teGap / 2];
    upperRev[upperRev.length - 1] = [0, 0];
    lowerNoDupLE[lowerNoDupLE.length - 1] = [1, -teGap / 2];
    return [...upperRev, ...lowerNoDupLE];
  }

  const computePolars = async (af: Airfoil) => {
    setIsComputing(true);
    setError(null);
    try {
      const editedPoints = exportSeligCoords(af, { nPerSurface: 120, spacing: "cosine" }).points;
      const baselinePoints = referencePointsSelig(af.teGap);

      const res = await fetch("/api/polars", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseline_points: baselinePoints,
          edited_points: editedPoints,
          alpha_start: alphaStart,
          alpha_end: alphaEnd,
          alpha_step: alphaStep,
          Re,
          model_size: modelSize,
        }),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { baseline: Record<string, number[]>; edited: Record<string, number[]> };
      setPolars(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsComputing(false);
    }
  };

  useEffect(() => {
    if (!autoCompute) return;
    computePolars(debouncedAirfoil);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCompute, debouncedAirfoil, Re, alphaStart, alphaEnd, alphaStep, modelSize]);

  const downloadDat = () => {
    const blob = new Blob([seligText], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${airfoil.name.replace(/\s+/g, "_")}.dat`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyDat = async () => {
    await navigator.clipboard.writeText(seligText);
  };

  return (
    <aside className="panel">
      <section>
        <h2>View</h2>
        <label>
          Zoom: <b>{zoom.toFixed(1)}&times;</b>
          <input
            type="range"
            min={0.5}
            max={40}
            step={0.1}
            value={zoom}
            onChange={(e) => onZoomChange(parseFloat(e.target.value))}
          />
        </label>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={showReference}
            onChange={(e) => onShowReferenceChange(e.target.checked)}
          />
          <span>Show NACA 0012 reference (dashed yellow)</span>
        </label>
        <div className="btn-row">
          <button onClick={onResetView}>Reset view</button>
        </div>
        <p className="hint">
          Max deviation from analytic NACA 0012: <b>{maxDevPct.toFixed(3)}% chord</b>
        </p>
        <p className="hint">Scroll-wheel over the canvas to zoom at cursor. Drag an empty area to pan.</p>
      </section>

      <section>
        <h2>Sampling</h2>
        <label>
          Points per surface: <b>{samplesPerSurface}</b>
          <input
            type="range"
            min={20}
            max={200}
            step={2}
            value={samplesPerSurface}
            onChange={(e) => onSamplesChange(parseInt(e.target.value, 10))}
          />
        </label>
        <label>
          Spacing:
          <select value={spacing} onChange={(e) => onSpacingChange(e.target.value as "cosine" | "uniform")}>
            <option value="cosine">Cosine (dense at LE/TE)</option>
            <option value="uniform">Uniform</option>
          </select>
        </label>
        <label>
          TE gap (% chord): <b>{(airfoil.teGap * 100).toFixed(2)}</b>
          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={airfoil.teGap * 100}
            onChange={(e) => onTeGapChange(parseFloat(e.target.value) / 100)}
          />
        </label>
      </section>

      <section>
        <h2>NeuralFoil polars</h2>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={autoCompute}
            onChange={(e) => setAutoCompute(e.target.checked)}
          />
          <span>Auto-compute after edits (debounced)</span>
        </label>
        <div className="grid-2">
          <label>
            Re
            <input
              className="text"
              value={Re}
              onChange={(e) => setRe(Number(e.target.value))}
              inputMode="numeric"
            />
          </label>
          <label>
            Model
            <select value={modelSize} onChange={(e) => setModelSize(e.target.value as any)}>
              <option value="tiny">tiny</option>
              <option value="small">small</option>
              <option value="medium">medium</option>
              <option value="large">large</option>
              <option value="xlarge">xlarge</option>
            </select>
          </label>
          <label>
            α start (deg)
            <input className="text" value={alphaStart} onChange={(e) => setAlphaStart(Number(e.target.value))} />
          </label>
          <label>
            α end (deg)
            <input className="text" value={alphaEnd} onChange={(e) => setAlphaEnd(Number(e.target.value))} />
          </label>
          <label>
            α step (deg)
            <input className="text" value={alphaStep} onChange={(e) => setAlphaStep(Number(e.target.value))} />
          </label>
          <div />
        </div>
        <div className="btn-row">
          <button disabled={isComputing} onClick={() => computePolars(airfoil)}>
            {isComputing ? "Computing…" : "Compute now"}
          </button>
        </div>
        {error && <p className="hint" style={{ color: "#ff7a7a" }}>{error}</p>}
        {polars?.edited?.CL && polars?.edited?.CD && (
          <p className="hint">
            Returned {polars.edited.CL.length} points. (baseline vs edited)
          </p>
        )}
        {polars && polars.baseline?.CL && polars.edited?.CL && (
          <PolarPlots baseline={polars.baseline} edited={polars.edited} />
        )}
      </section>

      <section>
        <h2>Actions</h2>
        <div className="btn-row">
          <button onClick={onReset}>Reset to NACA 0012</button>
          <button onClick={copyDat}>Copy .dat</button>
          <button onClick={downloadDat}>Download .dat</button>
        </div>
        <p className="hint">
          Drag any blue/red point. <kbd>Shift</kbd>+click a blue/red point to remove.
          Double-click a polygon segment to insert one. Teal handles are LE radius (vertical only).
        </p>
      </section>

      <section>
        <h2>Selig coordinates ({coords.points.length} pts)</h2>
        <pre className="coords-box">{seligText}</pre>
      </section>
    </aside>
  );
}
