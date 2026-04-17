import { useMemo } from "react";
import type { Airfoil } from "../spline/airfoil";
import { maxDeviationFromNaca, sampleAirfoil } from "../spline/airfoil";
import { exportSeligCoords, formatSelig } from "../export/selig";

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
