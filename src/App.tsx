import { useCallback, useState } from "react";
import "./App.css";
import { AirfoilEditor } from "./components/AirfoilEditor";
import { CoordinatePanel } from "./components/CoordinatePanel";
import { buildNaca0012, withFixedPoints, type Airfoil } from "./spline/airfoil";

export default function App() {
  const [airfoil, setAirfoil] = useState<Airfoil>(() => buildNaca0012());
  const [samples, setSamples] = useState(80);
  const [spacing, setSpacing] = useState<"cosine" | "uniform">("cosine");
  const [zoom, setZoom] = useState(1);
  const [showReference, setShowReference] = useState(true);
  const [resetViewCounter, setResetViewCounter] = useState(0);

  const reset = useCallback(() => setAirfoil(buildNaca0012()), []);

  const changeTeGap = useCallback((gap: number) => {
    setAirfoil((prev) => withFixedPoints({ ...prev, teGap: gap }));
  }, []);

  const resetView = useCallback(() => {
    setZoom(1);
    setResetViewCounter((c) => c + 1);
  }, []);

  return (
    <div className="app">
      <header className="topbar">
        <h1>Airfoil Spline Editor</h1>
        <span className="subtitle">{airfoil.name} &middot; cubic B-spline</span>
      </header>
      <main className="main">
        <div className="editor-wrap">
          <AirfoilEditor
            key={resetViewCounter}
            airfoil={airfoil}
            onChange={setAirfoil}
            zoom={zoom}
            onZoomChange={setZoom}
            showReference={showReference}
          />
        </div>
        <CoordinatePanel
          airfoil={airfoil}
          samplesPerSurface={samples}
          spacing={spacing}
          zoom={zoom}
          showReference={showReference}
          onSamplesChange={setSamples}
          onSpacingChange={setSpacing}
          onTeGapChange={changeTeGap}
          onReset={reset}
          onZoomChange={setZoom}
          onResetView={resetView}
          onShowReferenceChange={setShowReference}
        />
      </main>
    </div>
  );
}
