// Verify every statistical claim in ScrollStory.jsx + PLAN.md against raw data.
// Run from project root: node scripts/verify-findings.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Papa from 'papaparse';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const csvPath = path.join(__dirname, '..', 'public', 'cmu-sleep.csv');
const csvText = fs.readFileSync(csvPath, 'utf8');

const parsed = Papa.parse(csvText, {
  header: true,
  skipEmptyLines: true,
  dynamicTyping: true,
});

// Match the pipeline's filter exactly.
const kept = parsed.data.filter(
  (d) =>
    d != null &&
    d.subject_id != null &&
    d.TotalSleepTime != null &&
    !Number.isNaN(d.TotalSleepTime) &&
    d.term_gpa != null &&
    !Number.isNaN(d.term_gpa),
);

console.log(`Rows kept: ${kept.length} (expected 634)`);

// OLS helper.
function ols(xs, ys) {
  const pairs = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const y = ys[i];
    if (x == null || y == null || Number.isNaN(x) || Number.isNaN(y)) continue;
    pairs.push([x, y]);
  }
  if (pairs.length < 2) return null;
  const n = pairs.length;
  const xBar = pairs.reduce((s, p) => s + p[0], 0) / n;
  const yBar = pairs.reduce((s, p) => s + p[1], 0) / n;
  let cov = 0;
  let varX = 0;
  let ssTot = 0;
  for (const [x, y] of pairs) {
    cov += (x - xBar) * (y - yBar);
    varX += (x - xBar) ** 2;
    ssTot += (y - yBar) ** 2;
  }
  const slope = cov / varX;
  const intercept = yBar - slope * xBar;
  let ssRes = 0;
  for (const [x, y] of pairs) {
    const pred = slope * x + intercept;
    ssRes += (y - pred) ** 2;
  }
  const r2 = ssTot === 0 ? null : 1 - ssRes / ssTot;
  return { slope, intercept, r2, n };
}

const sleepHours = kept.map((d) => d.TotalSleepTime / 60);
const termGpa = kept.map((d) => d.term_gpa);
const cumGpa = kept.map((d) => d.cum_gpa);

// 1. Raw: termGpa ~ sleepHours
const raw = ols(sleepHours, termGpa);
console.log('\n--- RAW: termGpa ~ sleepHours ---');
console.log(`slope = ${raw.slope.toFixed(4)} GPA per hour`);
console.log(`intercept = ${raw.intercept.toFixed(4)}`);
console.log(`R² = ${raw.r2.toFixed(4)} (${(raw.r2 * 100).toFixed(1)}%)`);
console.log(`n = ${raw.n}`);

// 2. cum_gpa baseline: termGpa ~ cumGpa
const baseline = ols(cumGpa, termGpa);
console.log('\n--- BASELINE: termGpa ~ cumGpa ---');
console.log(`slope = ${baseline.slope.toFixed(4)}`);
console.log(`intercept = ${baseline.intercept.toFixed(4)}`);
console.log(`R² = ${baseline.r2.toFixed(4)} (${(baseline.r2 * 100).toFixed(1)}%)`);
console.log(`n = ${baseline.n}`);

// 3. Residual regression: (termGpa - predicted_from_cumGpa) ~ sleepHours
const residuals = kept.map((d) => {
  if (d.cum_gpa == null || Number.isNaN(d.cum_gpa)) return null;
  const predicted = baseline.slope * d.cum_gpa + baseline.intercept;
  return d.term_gpa - predicted;
});
const residualReg = ols(sleepHours, residuals);
console.log('\n--- RESIDUAL: (termGpa - predicted_from_cumGpa) ~ sleepHours ---');
console.log(`slope = ${residualReg.slope.toFixed(4)} residual GPA per hour`);
console.log(`intercept = ${residualReg.intercept.toFixed(4)}`);
console.log(`R² = ${residualReg.r2.toFixed(4)} (${(residualReg.r2 * 100).toFixed(1)}%)`);
console.log(`n = ${residualReg.n}`);

// 4. Confound check: do high-cumGPA students actually sleep more?
const cumSleepReg = ols(cumGpa, sleepHours);
console.log('\n--- CONFOUND CHECK: sleepHours ~ cumGpa ---');
console.log(`slope = ${cumSleepReg.slope.toFixed(4)} extra hours per 1.0 cum GPA`);
console.log(`R² = ${cumSleepReg.r2.toFixed(4)}`);
console.log(`Interpretation: ${cumSleepReg.slope > 0 ? 'YES — stronger students slept more' : 'NO — scene 3 narrative is wrong'}`);

// 5. Summary table for the narrative
console.log('\n=== NARRATIVE-VS-REALITY CHECK ===');
console.log(`Scene 2 copy: "Every extra hour ... about a tenth of a grade point"`);
console.log(`  Reality: ${raw.slope.toFixed(3)} GPA per hour → ${raw.slope >= 0.09 && raw.slope <= 0.14 ? 'OK (close to 0.1)' : 'MISMATCH'}`);
console.log(`Scene 3 copy: "students who were already strong also got more sleep"`);
console.log(`  Reality: sleepHours~cumGpa slope = ${cumSleepReg.slope.toFixed(3)} → ${cumSleepReg.slope > 0.05 ? 'TRUE' : 'WEAK/FALSE'}`);
console.log(`Scene 4 copy: "The trend narrows. It doesn't vanish."`);
console.log(`  Raw slope: ${raw.slope.toFixed(3)}`);
console.log(`  Residual slope: ${residualReg.slope.toFixed(3)}`);
console.log(`  Narrowed? ${residualReg.slope < raw.slope ? 'YES' : 'NO'}`);
console.log(`  Vanished? ${residualReg.slope < 0.01 ? 'YES — story breaks' : 'NO — story holds'}`);
console.log(`PNAS paper reports ~0.07 residual GPA per hour.`);
console.log(`  Our computed residual: ${residualReg.slope.toFixed(3)}`);
console.log(`  Match? ${Math.abs(residualReg.slope - 0.07) < 0.02 ? 'CLOSE' : 'OFF'}`);

// 6. Overlay number format check
console.log('\n=== OVERLAY DISPLAY ===');
console.log(`Scene 'simple' overlay will show: +${raw.slope.toFixed(2)}`);
console.log(`Scene 'residual' overlay will show: +${residualReg.slope.toFixed(2)}`);
