# Airfoil Spline Editor

Interactive web app for shaping an airfoil by dragging spline control points.
Phase 1: geometry editor. Phase 2 (planned): hook the exported coordinates
into NeuralFoil for polar computation.

## Spline choice

Clamped cubic uniform **B-splines**, one per surface. Rationale is in the header
comment of `src/spline/bspline.ts`. Summary:

- Local control &mdash; dragging one handle only reshapes nearby segments.
- Clamped ends &mdash; curve passes exactly through the first and last control
  points, which gives the fixed LE (0,0) and TE points for free.
- C2 continuity at degree 3 &mdash; always smooth-looking.
- Clean, standard, trivial to sample for NeuralFoil later.

XFLR5's Spline Foil mode is used only as a **behavioural reference**; all
spline code here is written from scratch so the project's licensing stays
flexible (XFLR5 is GPL).

## Topology

- **Upper surface**: clamped cubic B-spline with control points
  `[LE=(0,0), cp_1, ..., cp_N, TE_upper=(1, +gap/2)]`.
- **Lower surface**: clamped cubic B-spline with control points
  `[LE=(0,0), cp_1, ..., cp_N, TE_lower=(1, -gap/2)]`.
- LE and TE control points are fixed (rendered as white outlined circles and
  not draggable). `gap` defaults to 0.25% chord and is adjustable in the UI.
- `N = 6` draggable control points per surface on load.

## Interaction

- **Drag** any coloured (blue/red) control point.
- **Shift+click** a control point to remove it.
- **Double-click** a segment of the dashed control polygon to insert a new
  control point between its endpoints.
- **TE gap slider** adjusts the vertical separation of the trailing edge
  points in percent of chord.
- **Sampling controls** set the point count and uniform/cosine spacing used
  for the exported coordinates.
- **Copy .dat / Download .dat** outputs Selig-format coordinates (TE &rarr;
  upper &rarr; LE &rarr; lower &rarr; TE), ready for NeuralFoil / XFOIL.
- **Reset to NACA 0012** restores the initial control points.

## Running locally

Prerequisites:

- Node.js 20.19+ or 22.12+ recommended. Works on 22.9 with a harmless warning.
- Python 3.10+ (for NeuralFoil backend, phase 2)

```bash
npm install
npm run dev
```

Then open <http://localhost:5173/>.

## NeuralFoil backend (phase 2)

The React app calls a small FastAPI service at `/api/*`. In local dev, Vite proxies
`/api` to `http://127.0.0.1:8000`.

Start the backend in a second terminal:

```bash
python3 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -r backend/requirements.txt
uvicorn backend.app:app --reload --port 8000
```

Then in the app's right panel, use **NeuralFoil polars**:

- Click **Compute now**, or enable **Auto-compute after edits (debounced)**.

To produce a production bundle:

```bash
npm run build
npm run preview
```

## Project layout

```
src/
  spline/
    bspline.ts       Clamped cubic B-spline math (de Boor).
    airfoil.ts       Airfoil model + NACA 0012 init + CP mutation helpers.
  export/
    selig.ts         Sample the airfoil and emit Selig-format coordinates.
  components/
    AirfoilEditor.tsx   SVG canvas with draggable handles.
    CoordinatePanel.tsx Side panel: controls + live Selig text.
  App.tsx            Top-level wiring and layout.
```

## Phase-2 hook (NeuralFoil)

`src/export/selig.ts::exportSeligCoords(airfoil, { nPerSurface, spacing })`
returns

```ts
{ name: string, points: [number, number][] }
```

with `points` ordered TE-upper &rarr; LE &rarr; TE-lower. That array can be
handed straight to NeuralFoil's Python API (via a small backend) or to any
JS port without any further transformation.
