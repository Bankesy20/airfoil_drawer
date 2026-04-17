/**
 * Airfoil model.
 *
 * Topology: two independent clamped cubic B-splines, one for the upper
 * surface and one for the lower. They share a fixed leading-edge control
 * point at (0, 0) and each has its own trailing-edge point at x = 1,
 * stacked vertically with a small configurable gap.
 *
 * Control-point layout per surface (indices):
 *
 *   0               LE  (0, 0)              FIXED both axes
 *   1               nose radius handle      x = 0, y FREE (vertical only)
 *   2 .. len - 2    interior body CPs       both axes FREE
 *   len - 1         TE (1, +/- gap/2)       FIXED both axes
 *
 * Pinning CP 1 to x = 0 forces the first polygon leg to be vertical, so
 * the B-spline has a vertical tangent at the LE. That is what produces a
 * smooth rounded nose; dragging the nose handle up/down directly controls
 * the leading-edge radius.
 *
 * The initial NACA 0012 shape is produced by a least-squares fit of the
 * spline to samples of the analytic NACA 0012 thickness distribution,
 * respecting the fixed-point constraints. Just placing CPs on NACA points
 * does not work - the B-spline is approximating, not interpolating, and
 * the result is noticeably thinner than a real NACA 0012.
 */

import type { Vec2 } from "./bspline";
import { sampleCosine, sampleUniform } from "./bspline";
import { fitBSpline } from "./fit";

export const DEGREE = 3;
/**
 * Knot vector is uniform (stretch = 1). We considered clustering knots
 * toward the LE, but the sqrt(x) parameterisation used in the initial
 * NACA 0012 fit already gives dense effective resolution near the nose,
 * so uniform knots are sufficient and simpler. Changing this to < 1
 * would cluster interior knots toward t = 0 if the fit ever needed more
 * LE resolution on a very low CP count.
 */
export const KNOT_STRETCH = 1;

export type Surface = "upper" | "lower";
export type ConstraintKind = "fixed" | "verticalOnly" | "free";

export interface Airfoil {
  name: string;
  /** Gap at trailing edge, as a fraction of chord. */
  teGap: number;
  upper: Vec2[];
  lower: Vec2[];
}

/** Return the constraint class for a given control-point index. */
export function constraintFor(
  _surface: Surface,
  index: number,
  surfaceLen: number,
): ConstraintKind {
  if (index === 0 || index === surfaceLen - 1) return "fixed";
  if (index === 1) return "verticalOnly";
  return "free";
}

export function isFixedIndex(surface: Surface, index: number, len: number): boolean {
  return constraintFor(surface, index, len) === "fixed";
}

/**
 * NACA 4-digit symmetric thickness distribution, closed-TE variant
 * (coefficient -0.1036, so y(1) = 0 exactly). `t` is maximum thickness
 * as a fraction of chord; 0.12 for NACA 0012.
 */
export function nacaThickness(x: number, t: number): number {
  if (x <= 0) return 0;
  return (
    5 *
    t *
    (0.2969 * Math.sqrt(x) -
      0.126 * x -
      0.3516 * x * x +
      0.2843 * x * x * x -
      0.1036 * x * x * x * x)
  );
}

/**
 * Analytic NACA 0012 reference surfaces, sampled with cosine distribution.
 * Used for the "overlay reference" toggle and for the live max-deviation
 * readout so the fit quality is falsifiable, not vibes.
 */
export function nacaReference(
  thickness: number = 0.12,
  nPerSurface: number = 200,
): SampledAirfoil {
  const upper: Vec2[] = new Array(nPerSurface);
  const lower: Vec2[] = new Array(nPerSurface);
  for (let i = 0; i < nPerSurface; i++) {
    const beta = (i * Math.PI) / (nPerSurface - 1);
    const x = 0.5 * (1 - Math.cos(beta));
    const y = nacaThickness(x, thickness);
    upper[i] = { x, y };
    lower[i] = { x, y: -y };
  }
  return { upper, lower };
}

/** Cubic TE-gap ramp: no distortion away from TE, smooth blend in. */
function teGapRamp(x: number): number {
  return x * x * x;
}

/**
 * Build target samples of NACA 0012 for one surface, then least-squares
 * fit control points to them with the LE / nose / TE constraints applied.
 */
function fitNacaSurface(
  isUpper: boolean,
  teGap: number,
  nInterior: number,
  thickness: number,
): Vec2[] {
  // CPs per surface: LE + nose + nInterior + TE
  const nCP = nInterior + 3;
  const sign = isUpper ? 1 : -1;

  // Sample NACA 0012 uniformly in t = sqrt(x). This gives dense samples
  // near the LE, which is what the spline needs to reproduce the nose
  // radius. The TE gap is added with a cubic ramp so the deviation
  // from true NACA is concentrated in the last ~20% of chord and the
  // mid-chord shape is unaffected even at large gaps.
  const M = 120;
  const targets: Vec2[] = new Array(M);
  const params: number[] = new Array(M);
  const halfGap = (sign * teGap) / 2;
  for (let j = 0; j < M; j++) {
    const t = j / (M - 1);
    const x = t * t;
    const y = sign * nacaThickness(x, thickness) + halfGap * teGapRamp(x);
    targets[j] = { x, y };
    params[j] = t;
  }
  targets[0] = { x: 0, y: 0 };
  targets[M - 1] = { x: 1, y: halfGap };

  const teY = (sign * teGap) / 2;
  const fixedX: Record<number, number> = { 0: 0, 1: 0, [nCP - 1]: 1 };
  const fixedY: Record<number, number> = { 0: 0, [nCP - 1]: teY };

  return fitBSpline(targets, params, {
    nCP,
    degree: DEGREE,
    fixedX,
    fixedY,
    knotStretch: KNOT_STRETCH,
  });
}

export interface BuildOptions {
  nInterior?: number;
  teGap?: number;
  thickness?: number;
  name?: string;
}

export function buildNaca0012(opts: BuildOptions = {}): Airfoil {
  const nInterior = opts.nInterior ?? 5;
  const teGap = opts.teGap ?? 0.0025;
  const thickness = opts.thickness ?? 0.12;
  const name = opts.name ?? "NACA 0012";

  const upper = fitNacaSurface(true, teGap, nInterior, thickness);
  const lower = fitNacaSurface(false, teGap, nInterior, thickness);

  return { name, teGap, upper, lower };
}

/** Re-apply fixed constraints (useful after a TE-gap change). */
export function withFixedPoints(airfoil: Airfoil): Airfoil {
  const fix = (arr: Vec2[], isUpper: boolean): Vec2[] => {
    const teY = (isUpper ? 1 : -1) * (airfoil.teGap / 2);
    const next = arr.slice();
    next[0] = { x: 0, y: 0 };
    // Nose handle: keep x locked to 0 but preserve current y.
    if (next.length >= 2) {
      next[1] = { x: 0, y: next[1].y };
    }
    next[next.length - 1] = { x: 1, y: teY };
    return next;
  };
  return {
    ...airfoil,
    upper: fix(airfoil.upper, true),
    lower: fix(airfoil.lower, false),
  };
}

/** Move a control point, honouring its constraint class. */
export function moveControlPoint(
  airfoil: Airfoil,
  surface: Surface,
  index: number,
  newPos: Vec2,
): Airfoil {
  const arr = airfoil[surface];
  const kind = constraintFor(surface, index, arr.length);
  if (kind === "fixed") return airfoil;

  const next = arr.slice();
  if (kind === "verticalOnly") {
    // x locked to 0, y constrained to stay on correct side of the LE.
    const minMag = 1e-4;
    let y = newPos.y;
    if (surface === "upper") y = Math.max(minMag, y);
    else y = Math.min(-minMag, y);
    next[index] = { x: 0, y };
  } else {
    const x = Math.max(1e-4, Math.min(0.9999, newPos.x));
    next[index] = { x, y: newPos.y };
  }
  return { ...airfoil, [surface]: next };
}

/** Insert a new free CP between two existing interior CPs. */
export function addControlPoint(airfoil: Airfoil, surface: Surface, atIndex: number): Airfoil {
  const arr = airfoil[surface];
  // Only allow inserting *after* the nose handle (index 1) and before the TE.
  const i = Math.max(2, Math.min(arr.length - 1, atIndex));
  const a = arr[i - 1];
  const b = arr[i];
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const next = [...arr.slice(0, i), mid, ...arr.slice(i)];
  return { ...airfoil, [surface]: next };
}

export function removeControlPoint(airfoil: Airfoil, surface: Surface, index: number): Airfoil {
  const arr = airfoil[surface];
  if (constraintFor(surface, index, arr.length) !== "free") return airfoil;
  // Minimum CPs to keep a valid cubic with nose handle + at least one interior: 5.
  if (arr.length <= DEGREE + 2) return airfoil;
  return { ...airfoil, [surface]: [...arr.slice(0, index), ...arr.slice(index + 1)] };
}

export interface SampledAirfoil {
  upper: Vec2[];
  lower: Vec2[];
}

export function sampleAirfoil(
  airfoil: Airfoil,
  nPerSurface: number,
  spacing: "cosine" | "uniform" = "cosine",
): SampledAirfoil {
  const sampler = spacing === "cosine" ? sampleCosine : sampleUniform;
  return {
    upper: sampler(airfoil.upper, DEGREE, nPerSurface, KNOT_STRETCH),
    lower: sampler(airfoil.lower, DEGREE, nPerSurface, KNOT_STRETCH),
  };
}

/**
 * Maximum |spline_y - naca_y| over both surfaces, as a fraction of chord.
 * Gives a single number you can watch in the UI to confirm the rendered
 * shape matches the analytic NACA 0012.
 */
export function maxDeviationFromNaca(
  sampled: SampledAirfoil,
  thickness: number = 0.12,
): number {
  let worst = 0;
  for (const p of sampled.upper) {
    const err = Math.abs(p.y - nacaThickness(p.x, thickness));
    if (err > worst) worst = err;
  }
  for (const p of sampled.lower) {
    const err = Math.abs(p.y + nacaThickness(p.x, thickness));
    if (err > worst) worst = err;
  }
  return worst;
}
