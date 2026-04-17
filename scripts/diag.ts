/**
 * Diagnostic: compare the fitted B-spline airfoil to the analytic
 * NACA 0012 thickness curve. Run with: `npx tsx scripts/diag.ts`
 */
import { buildNaca0012, sampleAirfoil } from "../src/spline/airfoil";

function nacaY(x: number, t = 0.12): number {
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

function reportSurface(name: string, pts: { x: number; y: number }[], sign: 1 | -1) {
  // Sort by x to dedupe from spline param ordering.
  const sorted = [...pts].sort((a, b) => a.x - b.x);
  let maxAbs = 0;
  let maxErr = 0;
  let maxErrX = 0;
  let maxY = 0;
  let maxYx = 0;
  for (const p of sorted) {
    const yTarget = sign * nacaY(p.x);
    const err = p.y - yTarget;
    if (Math.abs(err) > Math.abs(maxErr)) {
      maxErr = err;
      maxErrX = p.x;
    }
    if (sign === 1 ? p.y > maxY : p.y < maxY) {
      maxY = p.y;
      maxYx = p.x;
    }
    maxAbs = Math.max(maxAbs, Math.abs(p.y));
  }
  console.log(`--- ${name} ---`);
  console.log(
    `  max |y| (thickness peak)   = ${maxAbs.toFixed(5)} at x=${maxYx.toFixed(3)}  (NACA: 0.06000 at x=0.300)`,
  );
  console.log(
    `  max error vs NACA analytic = ${maxErr.toFixed(5)} at x=${maxErrX.toFixed(3)}  (% chord: ${(Math.abs(maxErr) * 100).toFixed(3)}%)`,
  );
}

const af = buildNaca0012();
const N = 200;
const sampled = sampleAirfoil(af, N, "cosine");

console.log(`TE gap = ${af.teGap}`);
console.log(`Upper CPs (${af.upper.length}):`);
af.upper.forEach((p, i) =>
  console.log(`  [${i}] (${p.x.toFixed(4)}, ${p.y.toFixed(5)})`),
);
console.log(`Lower CPs (${af.lower.length}):`);
af.lower.forEach((p, i) =>
  console.log(`  [${i}] (${p.x.toFixed(4)}, ${p.y.toFixed(5)})`),
);
console.log("");

reportSurface("Upper", sampled.upper, 1);
reportSurface("Lower", sampled.lower, -1);

// Also print a few specific station values we can eyeball.
console.log("\nStations (upper):  x   y_spline   y_naca   error");
for (const xt of [0.01, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 0.9]) {
  const near = [...sampled.upper].sort(
    (a, b) => Math.abs(a.x - xt) - Math.abs(b.x - xt),
  )[0];
  const y = near.y;
  const yn = nacaY(xt);
  console.log(
    `  ${xt.toFixed(2)}   ${y.toFixed(5)}   ${yn.toFixed(5)}   ${(y - yn).toFixed(5)}`,
  );
}
