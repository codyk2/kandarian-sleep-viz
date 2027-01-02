// Statistical utilities for the sleep & GPA visualization.
//
// This module is the single source of truth for:
//   - Linear regression and percentiles (used by the data pipeline and charts)
//   - Bootstrap CIs on linear regression slopes
//   - Per-subgroup slope estimates
//   - Practical-significance translation (slope -> letter grade prose)
//   - Confidence bands for chart overlays
//
// All functions are pure and deterministic when given a fixed seed, so the
// numbers a reader sees on screen are reproducible by `verify-stats.mjs`.
//
// Conventions:
//   - All inputs accept the `student` shape produced by processSleepData.js
//   - Null/NaN pairs are dropped silently (no exceptions)
//   - Default 1000 bootstrap iterations, 95% CI (alpha = 0.05), seed = 42

import { mean as d3Mean, variance as d3Variance } from 'd3';

// -----------------------------------------------------------------------------
// Seeded RNG (mulberry32). Period 2^32, deterministic for a given seed.
// We use this so bootstrap results don't jitter on page reload — a reader
// always sees the same CI, and the writeup can cite numbers verbatim.
// -----------------------------------------------------------------------------
export function seededRng(seed) {
  let state = seed >>> 0;
  return function rng() {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// -----------------------------------------------------------------------------
// Internal helpers
// -----------------------------------------------------------------------------

// Drop null/NaN pairs. Returns parallel arrays of valid (x, y).
function cleanPairs(students, xKey, yKey) {
  const xs = [];
  const ys = [];
  for (const s of students) {
    const x = s[xKey];
    const y = s[yKey];
    if (x == null || y == null || Number.isNaN(x) || Number.isNaN(y)) continue;
    xs.push(x);
    ys.push(y);
  }
  return { xs, ys };
}

// Ordinary least squares on cleaned parallel arrays. Returns null if degenerate.
function olsFit(xs, ys) {
  const n = xs.length;
  if (n < 2) return null;
  const xBar = d3Mean(xs);
  const yBar = d3Mean(ys);
  const varX = d3Variance(xs);
  if (!varX || varX === 0) return null;
  let cov = 0;
  for (let i = 0; i < n; i++) cov += (xs[i] - xBar) * (ys[i] - yBar);
  cov /= n - 1;
  const slope = cov / varX;
  const intercept = yBar - slope * xBar;
  return { slope, intercept };
}

// Resample (xs, ys) with replacement, n times, using rng. Pairs stay paired.
function bootstrapResample(xs, ys, rng) {
  const n = xs.length;
  const xb = new Array(n);
  const yb = new Array(n);
  for (let i = 0; i < n; i++) {
    const idx = Math.floor(rng() * n);
    xb[i] = xs[idx];
    yb[i] = ys[idx];
  }
  return { xs: xb, ys: yb };
}

// Linear-interpolated percentile over a sorted-ascending array.
export function percentile(sortedAsc, p) {
  if (sortedAsc.length === 0) return null;
  if (sortedAsc.length === 1) return sortedAsc[0];
  const idx = (sortedAsc.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedAsc[lo];
  return sortedAsc[lo] * (hi - idx) + sortedAsc[hi] * (idx - lo);
}

// -----------------------------------------------------------------------------
// Public API
// -----------------------------------------------------------------------------

/**
 * Least-squares line for y = slope * x + intercept, with R-squared.
 * Skips pairs where either value is null/NaN.
 *
 * @returns {{slope, intercept, rSquared, n}} — null fields if degenerate.
 */
export function linearRegression(xs, ys) {
  const pairs = xs.map((x, i) => ({ x, y: ys[i] }));
  const clean = cleanPairs(pairs, 'x', 'y');
  const n = clean.xs.length;
  const fit = olsFit(clean.xs, clean.ys);
  if (!fit) return { slope: null, intercept: null, rSquared: null, n };
  const yBar = d3Mean(clean.ys);
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    ssRes += (clean.ys[i] - (fit.slope * clean.xs[i] + fit.intercept)) ** 2;
    ssTot += (clean.ys[i] - yBar) ** 2;
  }
  return { ...fit, rSquared: ssTot === 0 ? null : 1 - ssRes / ssTot, n };
}

/**
 * Bootstrap CI on the slope of `yKey ~ xKey`.
 *
 * Uses 1000 paired resamples by default. Returns the OLS slope of the
 * original sample plus the alpha/2 and 1-alpha/2 percentiles of the
 * bootstrap distribution.
 *
 * @returns {{slope, intercept, ciLow, ciHigh, nIter, n}} — null fields if degenerate.
 */
export function bootstrapSlope(students, xKey, yKey, opts = {}) {
  const { nIter = 1000, alpha = 0.05, seed = 42 } = opts;
  const { xs, ys } = cleanPairs(students, xKey, yKey);
  const baseFit = olsFit(xs, ys);
  if (!baseFit) {
    return { slope: null, intercept: null, ciLow: null, ciHigh: null, nIter: 0, n: xs.length };
  }
  const rng = seededRng(seed);
  const slopes = new Array(nIter);
  for (let i = 0; i < nIter; i++) {
    const { xs: xb, ys: yb } = bootstrapResample(xs, ys, rng);
    const fit = olsFit(xb, yb);
    slopes[i] = fit ? fit.slope : NaN;
  }
  const valid = slopes.filter((v) => !Number.isNaN(v)).sort((a, b) => a - b);
  return {
    slope: baseFit.slope,
    intercept: baseFit.intercept,
    ciLow: percentile(valid, alpha / 2),
    ciHigh: percentile(valid, 1 - alpha / 2),
    nIter,
    n: xs.length,
  };
}

/**
 * Per-subgroup bootstrap slope. Drops groups with fewer than `minN` (default 10)
 * valid pairs, since CIs on tiny groups are uninformative.
 *
 * @returns Array<{group, n, slope, ciLow, ciHigh}> sorted by group label.
 */
export function subgroupSlopes(students, groupKey, xKey, yKey, opts = {}) {
  const { nIter = 1000, alpha = 0.05, seed = 42, minN = 10 } = opts;
  const groups = new Map();
  for (const s of students) {
    const g = s[groupKey];
    if (g == null || g === 'Unknown' || g === '') continue;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(s);
  }
  const results = [];
  for (const [g, rows] of groups) {
    const r = bootstrapSlope(rows, xKey, yKey, { nIter, alpha, seed });
    if (r.n < minN || r.slope == null) continue;
    results.push({
      group: g,
      n: r.n,
      slope: r.slope,
      ciLow: r.ciLow,
      ciHigh: r.ciHigh,
    });
  }
  results.sort((a, b) => String(a.group).localeCompare(String(b.group)));
  return results;
}

/**
 * Translate a GPA-per-hour slope to plain English a non-stats reader can grok.
 *
 * Convention: 1 letter grade = 1.0 GPA point (A=4, B=3, C=2 ...).
 * So a slope of 0.077 means each hour is worth ~7.7% of a letter grade,
 * or roughly 13 hours of cumulative sleep difference per full letter grade.
 *
 * @returns {{slope, slopeFormatted, hoursPerLetterGrade, prose}}
 */
export function practicalTranslation(slope) {
  if (slope == null || Number.isNaN(slope) || Math.abs(slope) < 1e-6) {
    return {
      slope: 0,
      slopeFormatted: '+0.000 GPA per hour',
      hoursPerLetterGrade: null,
      prose: 'No detectable per-hour effect.',
    };
  }
  const abs = Math.abs(slope);
  const sign = slope >= 0 ? '+' : '−';
  const slopeFormatted = `${sign}${abs.toFixed(3)} GPA per hour`;
  const hoursPerLetterGrade = 1 / abs;
  const hpgRounded = Math.round(hoursPerLetterGrade * 2) / 2; // round to 0.5
  const pctOfLetter = Math.round(abs * 100);
  const prose =
    `Each extra hour of average nightly sleep is worth about ${abs.toFixed(2)} GPA points` +
    ` (~${pctOfLetter}% of a letter grade). You'd need a ${hpgRounded}-hour per-night` +
    ` difference to account for one full letter grade — well beyond the natural range.`;
  return { slope, slopeFormatted, hoursPerLetterGrade, prose };
}

/**
 * Confidence band for the regression line.
 *
 * For each x in `xValues`, returns the alpha/2 and 1-alpha/2 percentiles of
 * the bootstrap predictions (slope_b * x + intercept_b across iterations),
 * plus the OLS prediction `yMid`.
 *
 * Used to draw a shaded ribbon around the regression line on the chart.
 *
 * @param {Array<number>} xValues — typically a fine-grained sweep across the chart's X domain.
 * @returns Array<{x, yLow, yMid, yHigh}>
 */
export function confidenceBand(students, xKey, yKey, xValues, opts = {}) {
  const { nIter = 1000, alpha = 0.05, seed = 42 } = opts;
  const { xs, ys } = cleanPairs(students, xKey, yKey);
  const baseFit = olsFit(xs, ys);
  if (!baseFit) {
    return xValues.map((x) => ({ x, yLow: null, yMid: null, yHigh: null }));
  }
  const rng = seededRng(seed);
  // preds[k][i] = prediction at xValues[k] in bootstrap iter i.
  const preds = xValues.map(() => new Array(nIter));
  for (let i = 0; i < nIter; i++) {
    const { xs: xb, ys: yb } = bootstrapResample(xs, ys, rng);
    const fit = olsFit(xb, yb);
    if (!fit) {
      for (let k = 0; k < xValues.length; k++) preds[k][i] = NaN;
      continue;
    }
    for (let k = 0; k < xValues.length; k++) {
      preds[k][i] = fit.slope * xValues[k] + fit.intercept;
    }
  }
  return xValues.map((x, k) => {
    const sorted = preds[k].filter((v) => !Number.isNaN(v)).sort((a, b) => a - b);
    return {
      x,
      yLow: percentile(sorted, alpha / 2),
      yMid: baseFit.slope * x + baseFit.intercept,
      yHigh: percentile(sorted, 1 - alpha / 2),
    };
  });
}

/**
 * Split students into two numeric arrays by a binary grouping variable.
 * Drops null/NaN outcome values silently.
 */
export function extractGroups(students, groupKey, valueKey, labelA, labelB) {
  const a = [];
  const b = [];
  for (const s of students) {
    const v = s[valueKey];
    if (v == null || Number.isNaN(v)) continue;
    if (s[groupKey] === labelA) a.push(v);
    else if (s[groupKey] === labelB) b.push(v);
  }
  return { a, b };
}

/**
 * Two-sided permutation test on the difference in means.
 *
 * Shuffles group labels 1000 times (Fisher-Yates, seeded RNG) and computes
 * the difference in means for each shuffle. The p-value is the fraction of
 * shuffled differences at least as extreme as the observed difference.
 *
 * @returns {{observedDiff, nullDist, pValue, nA, nB, meanA, meanB, nIter}}
 */
export function permutationTest(groupA, groupB, opts = {}) {
  const { nIter = 1000, seed = 42 } = opts;
  const nA = groupA.length;
  const nB = groupB.length;
  if (nA < 2 || nB < 2) {
    return { observedDiff: null, nullDist: [], pValue: null, nA, nB, meanA: null, meanB: null, nIter: 0 };
  }
  const meanA = d3Mean(groupA);
  const meanB = d3Mean(groupB);
  const observedDiff = meanA - meanB;

  const pool = groupA.concat(groupB);
  const n = pool.length;
  const rng = seededRng(seed);
  const nullDist = new Array(nIter);

  for (let iter = 0; iter < nIter; iter++) {
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    let sumA = 0;
    let sumB = 0;
    for (let i = 0; i < nA; i++) sumA += pool[i];
    for (let i = nA; i < n; i++) sumB += pool[i];
    nullDist[iter] = sumA / nA - sumB / nB;
  }

  const absObs = Math.abs(observedDiff);
  let extreme = 0;
  for (let i = 0; i < nIter; i++) {
    if (Math.abs(nullDist[i]) >= absObs) extreme++;
  }
  const pValue = extreme / nIter;

  return { observedDiff, nullDist, pValue, nA, nB, meanA, meanB, nIter };
}
