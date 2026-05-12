// Offline ground-truth verifier for src/data/stats.js.
//
// Loads the CSV from disk, runs the same processing pipeline the app uses,
// then exercises every public function in stats.js and asserts the numbers
// match the published PNAS finding (~0.077 residual GPA per hour) and other
// invariants the writeup will cite.
//
// Run from project root:
//   node scripts/verify-stats.mjs
//
// Exits 0 on all-pass, 1 on any failure.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import Papa from 'papaparse';

import { processStudentRows } from '../src/data/processSleepData.js';
import {
  bootstrapSlope,
  subgroupSlopes,
  practicalTranslation,
  confidenceBand,
} from '../src/data/stats.js';

// -----------------------------------------------------------------------------
// Output helpers
// -----------------------------------------------------------------------------

const RULE = '='.repeat(50);
let passCount = 0;
let failCount = 0;

function header(title) {
  console.log(RULE);
  console.log(title);
  console.log(RULE);
  console.log('');
}

function summary() {
  const total = passCount + failCount;
  console.log('');
  console.log(RULE);
  console.log(`SUMMARY: ${passCount}/${total} checks passed`);
  console.log(RULE);
}

function pass(msg) {
  passCount += 1;
  console.log(`PASS — ${msg}`);
}

function fail(msg) {
  failCount += 1;
  console.log(`FAIL — ${msg}`);
}

// Format a number with a leading sign character. Uses unicode minus for negatives.
function fmtSigned(v, digits = 3) {
  if (v == null || Number.isNaN(v)) return 'n/a';
  if (v >= 0) return `+${v.toFixed(digits)}`;
  return `−${Math.abs(v).toFixed(digits)}`;
}

function fmtCi(low, high, digits = 3) {
  return `[${fmtSigned(low, digits)}, ${fmtSigned(high, digits)}]`;
}

// Print an aligned table of subgroup-slope rows.
function printSubgroupTable(rows) {
  if (rows.length === 0) {
    console.log('  (no groups)');
    return;
  }
  const groupCol = Math.max(7, ...rows.map((r) => String(r.group).length));
  const header = `  ${'group'.padEnd(groupCol)}    n      slope      CI 95%`;
  console.log(header);
  console.log(`  ${'-'.repeat(groupCol)}    ----   --------   ----------------------`);
  for (const r of rows) {
    const g = String(r.group).padEnd(groupCol);
    const n = String(r.n).padStart(4);
    const slope = fmtSigned(r.slope).padStart(8);
    const ci = fmtCi(r.ciLow, r.ciHigh);
    console.log(`  ${g}    ${n}   ${slope}   ${ci}`);
  }
}

// -----------------------------------------------------------------------------
// Load + process the dataset
// -----------------------------------------------------------------------------

const __dirname = dirname(fileURLToPath(import.meta.url));
const csvPath = resolve(__dirname, '..', 'public', 'cmu-sleep.csv');
const csvText = readFileSync(csvPath, 'utf8');

const parsed = Papa.parse(csvText, {
  header: true,
  skipEmptyLines: true,
  dynamicTyping: true,
});

const { students } = processStudentRows(parsed.data);

// -----------------------------------------------------------------------------
// Begin checks
// -----------------------------------------------------------------------------

console.log('');
header('verify-stats.mjs — sleep-and-GPA stats checks');

// 1. Sample size check
console.log(`Loaded students: ${students.length}`);
if (students.length > 600) {
  pass(`students.length=${students.length} > 600 (expected ~634)`);
} else {
  fail(`students.length=${students.length} not > 600`);
}
console.log('');

// 2. Main residual slope
console.log('Main residual slope (sleepHours -> residualGpa):');
const main = bootstrapSlope(students, 'sleepHours', 'residualGpa');
console.log(`  slope     = ${fmtSigned(main.slope)}`);
console.log(`  CI 95%    = ${fmtCi(main.ciLow, main.ciHigh)}`);
console.log(`  n         = ${main.n}`);
{
  const slopeOk = main.slope >= 0.07 && main.slope <= 0.085;
  const nOk = main.n > 600;
  const ciExcludes0 = main.ciLow > 0;
  const ciNarrow = (main.ciHigh - main.ciLow) < 0.15;
  if (slopeOk && nOk && ciExcludes0 && ciNarrow) {
    pass('slope in [0.07, 0.085], n > 600, CI excludes 0, CI width < 0.15');
  } else {
    if (!slopeOk) fail(`slope ${fmtSigned(main.slope)} not in [0.07, 0.085]`);
    if (!nOk) fail(`n=${main.n} not > 600`);
    if (!ciExcludes0) fail(`ciLow=${fmtSigned(main.ciLow)} not > 0 (CI does not exclude 0)`);
    if (!ciNarrow) fail(`CI width ${(main.ciHigh - main.ciLow).toFixed(3)} not < 0.15`);
  }
}
console.log('');

// 3. Raw slope (sleepHours -> termGpa, no residualization)
console.log('Raw slope (sleepHours -> termGpa):');
const raw = bootstrapSlope(students, 'sleepHours', 'termGpa');
console.log(`  slope     = ${fmtSigned(raw.slope)}`);
console.log(`  CI 95%    = ${fmtCi(raw.ciLow, raw.ciHigh)}`);
console.log(`  n         = ${raw.n}`);
{
  if (raw.slope >= 0.10 && raw.slope <= 0.14) {
    pass(`raw slope ${fmtSigned(raw.slope)} in [0.10, 0.14] (expected ~0.119)`);
  } else {
    fail(`raw slope ${fmtSigned(raw.slope)} not in [0.10, 0.14]`);
  }
}
console.log('');

// 4. Subgroup slopes — gender
console.log('Subgroup slopes by gender (sleepHours -> residualGpa):');
const byGender = subgroupSlopes(students, 'gender', 'sleepHours', 'residualGpa');
printSubgroupTable(byGender);
{
  const has2 = byGender.length >= 2;
  const allBigEnough = byGender.every((r) => r.n >= 10);
  if (has2 && allBigEnough) {
    pass(`${byGender.length} groups, all with n >= 10`);
  } else {
    if (!has2) fail(`only ${byGender.length} groups, expected at least 2`);
    if (!allBigEnough) fail(`some group has n < 10`);
  }
}
console.log('');

// 5. Subgroup slopes — firstGen
console.log('Subgroup slopes by firstGen (sleepHours -> residualGpa):');
const byFirstGen = subgroupSlopes(students, 'firstGen', 'sleepHours', 'residualGpa');
printSubgroupTable(byFirstGen);
{
  const has2 = byFirstGen.length >= 2;
  const allBigEnough = byFirstGen.every((r) => r.n >= 10);
  if (has2 && allBigEnough) {
    pass(`${byFirstGen.length} groups, all with n >= 10`);
  } else {
    if (!has2) fail(`only ${byFirstGen.length} groups, expected at least 2`);
    if (!allBigEnough) fail(`some group has n < 10`);
  }
}
console.log('');

// 6. Subgroup slopes — cohort
console.log('Subgroup slopes by cohort (sleepHours -> residualGpa):');
const byCohort = subgroupSlopes(students, 'cohort', 'sleepHours', 'residualGpa');
printSubgroupTable(byCohort);
{
  const expected = ['lac1', 'lac2', 'nh', 'uw1', 'uw2'];
  const got = byCohort.map((r) => r.group).sort();
  const has5 = byCohort.length === 5;
  const namesOk = expected.every((c) => got.includes(c));
  const allBigEnough = byCohort.every((r) => r.n >= 10);
  if (has5 && namesOk && allBigEnough) {
    pass('5 cohort groups (lac1, lac2, nh, uw1, uw2), all with n >= 10');
  } else {
    if (!has5) fail(`got ${byCohort.length} cohort groups, expected 5`);
    if (!namesOk) fail(`expected cohorts ${expected.join(', ')}, got ${got.join(', ')}`);
    if (!allBigEnough) fail(`some cohort group has n < 10`);
  }
}
console.log('');

// 7. Practical translation
console.log('Practical translation for slope=0.077:');
const pt = practicalTranslation(0.077);
console.log(`  slopeFormatted       = ${pt.slopeFormatted}`);
console.log(`  hoursPerLetterGrade  = ${pt.hoursPerLetterGrade?.toFixed(3) ?? 'n/a'}`);
console.log(`  prose                = ${pt.prose}`);
{
  const hasGpaPoints = pt.prose.includes('GPA points');
  const hasLetterGrade = pt.prose.includes('letter grade');
  const hpgOk = pt.hoursPerLetterGrade >= 12 && pt.hoursPerLetterGrade <= 14;
  if (hasGpaPoints && hasLetterGrade && hpgOk) {
    pass('prose contains "GPA points" and "letter grade", hoursPerLetterGrade in [12, 14]');
  } else {
    if (!hasGpaPoints) fail('prose missing substring "GPA points"');
    if (!hasLetterGrade) fail('prose missing substring "letter grade"');
    if (!hpgOk) fail(`hoursPerLetterGrade=${pt.hoursPerLetterGrade} not in [12, 14]`);
  }
}
console.log('');

// 8. Confidence band sanity
console.log('Confidence band at x = [5, 6, 7, 8, 9]:');
const xs = [5, 6, 7, 8, 9];
const band = confidenceBand(students, 'sleepHours', 'residualGpa', xs);
for (const b of band) {
  const width = b.yHigh - b.yLow;
  console.log(
    `  x=${b.x}   yLow=${fmtSigned(b.yLow)}   yMid=${fmtSigned(b.yMid)}   yHigh=${fmtSigned(b.yHigh)}   width=${width.toFixed(3)}`,
  );
}
{
  const fiveEntries = band.length === 5;
  const orderedAtEachX = band.every((b) => b.yLow < b.yMid && b.yMid < b.yHigh);
  let monotonicYMid = true;
  for (let i = 1; i < band.length; i++) {
    if (band[i].yMid <= band[i - 1].yMid) monotonicYMid = false;
  }
  const widths = band.map((b) => b.yHigh - b.yLow);
  // Center of mass of sleepHours for this dataset is around the mean (~7).
  // We expect width at x=5 and x=9 (extremes) > width at x=7 (center).
  const widerAtExtremes = widths[0] > widths[2] && widths[4] > widths[2];
  if (fiveEntries && orderedAtEachX && monotonicYMid && widerAtExtremes) {
    pass('5 entries, yLow<yMid<yHigh, yMid increasing, band wider at extremes');
  } else {
    if (!fiveEntries) fail(`got ${band.length} entries, expected 5`);
    if (!orderedAtEachX) fail('some entry violates yLow < yMid < yHigh');
    if (!monotonicYMid) fail('yMid not monotonically increasing');
    if (!widerAtExtremes) {
      fail(
        `band width at extremes not > center: x=5 width=${widths[0].toFixed(3)},`
        + ` x=7 width=${widths[2].toFixed(3)}, x=9 width=${widths[4].toFixed(3)}`,
      );
    }
  }
}
console.log('');

// 9. Determinism — same seed, same numbers, twice in a row.
console.log('Determinism check (bootstrapSlope called twice with default opts):');
const det1 = bootstrapSlope(students, 'sleepHours', 'residualGpa');
const det2 = bootstrapSlope(students, 'sleepHours', 'residualGpa');
console.log(`  run 1: slope=${fmtSigned(det1.slope, 6)} ci=${fmtCi(det1.ciLow, det1.ciHigh, 6)}`);
console.log(`  run 2: slope=${fmtSigned(det2.slope, 6)} ci=${fmtCi(det2.ciLow, det2.ciHigh, 6)}`);
{
  const slopeSame = det1.slope === det2.slope;
  const ciLowSame = det1.ciLow === det2.ciLow;
  const ciHighSame = det1.ciHigh === det2.ciHigh;
  if (slopeSame && ciLowSame && ciHighSame) {
    pass('two runs produced identical slope and CI bounds');
  } else {
    fail(`runs differ — slope match=${slopeSame}, ciLow match=${ciLowSame}, ciHigh match=${ciHighSame}`);
  }
}

summary();
process.exit(failCount === 0 ? 0 : 1);
