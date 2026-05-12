import Papa from 'papaparse';
import { mean as d3Mean, variance as d3Variance, deviation as d3Deviation } from 'd3';

// Cohort codes match the public PNAS dataset (cmu-sleep.csv).
// The CSV ships with five cohort codes: lac1, lac2, nh, uw1, uw2.
// Labels here are the dataset's identifiers; institution mapping per the
// 2023 PNAS study (Creswell et al.) can be confirmed against the paper if
// the dashboard ever surfaces these to the reader.
export const COHORT_LABELS = {
  lac1: 'LAC 1',
  lac2: 'LAC 2',
  nh: 'NH',
  uw1: 'UW 1',
  uw2: 'UW 2',
};

const CONSISTENCY_LABELS = [
  'Very consistent',
  'Consistent',
  'Erratic',
  'Very erratic',
];

const CHRONOTYPE_LABELS = [
  'Early bird',
  'Morning',
  'Evening',
  'Night owl',
];

// Decode numeric demographic codes to string labels.
function decodeGender(v) {
  if (v === 0) return 'Male';
  if (v === 1) return 'Female';
  return 'Unknown';
}

function decodeRace(v) {
  if (v === 0) return 'Non-underrepresented';
  if (v === 1) return 'Underrepresented';
  return 'Unknown';
}

function decodeFirstGen(v) {
  if (v === 0) return 'No';
  if (v === 1) return 'Yes';
  return 'Unknown';
}

// Linear interpolation percentile over a sorted ascending array.
function percentile(sortedAsc, p) {
  if (sortedAsc.length === 0) return null;
  if (sortedAsc.length === 1) return sortedAsc[0];
  const idx = (sortedAsc.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedAsc[lo];
  const frac = idx - lo;
  return sortedAsc[lo] * (1 - frac) + sortedAsc[hi] * frac;
}

// Assign quartile bucket given a sorted-ascending reference array and a value.
// Returns the index 0..3 corresponding to the quartile. null-safe.
function quartileIndex(sortedAsc, value) {
  if (value == null || Number.isNaN(value) || sortedAsc.length === 0) return null;
  const q1 = percentile(sortedAsc, 0.25);
  const q2 = percentile(sortedAsc, 0.5);
  const q3 = percentile(sortedAsc, 0.75);
  if (value <= q1) return 0;
  if (value <= q2) return 1;
  if (value <= q3) return 2;
  return 3;
}

// Fixed thresholds for the GPA ridgeline plot (not quartiles).
function gpaBucket(termGpa) {
  if (termGpa == null || Number.isNaN(termGpa)) return null;
  if (termGpa < 2.5) return '<2.5';
  if (termGpa < 3.0) return '2.5-3.0';
  if (termGpa < 3.5) return '3.0-3.5';
  return '3.5+';
}

// Ordinary least squares for y = slope*x + intercept, plus r-squared.
// Ignores pairs where either value is null/NaN.
function linearRegression(xs, ys) {
  const pairs = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const y = ys[i];
    if (x == null || y == null || Number.isNaN(x) || Number.isNaN(y)) continue;
    pairs.push([x, y]);
  }
  if (pairs.length < 2) {
    return { slope: null, intercept: null, rSquared: null, n: pairs.length };
  }
  const xArr = pairs.map((p) => p[0]);
  const yArr = pairs.map((p) => p[1]);
  const xBar = d3Mean(xArr);
  const yBar = d3Mean(yArr);
  const varX = d3Variance(xArr);
  // cov(x,y) via population covariance isn't in d3; compute manually.
  // Use sample covariance to match d3.variance (which is sample variance).
  let covSum = 0;
  for (let i = 0; i < xArr.length; i++) {
    covSum += (xArr[i] - xBar) * (yArr[i] - yBar);
  }
  const covXY = covSum / (xArr.length - 1);
  if (!varX || varX === 0) {
    return { slope: null, intercept: null, rSquared: null, n: pairs.length };
  }
  const slope = covXY / varX;
  const intercept = yBar - slope * xBar;
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < xArr.length; i++) {
    const pred = slope * xArr[i] + intercept;
    ssRes += (yArr[i] - pred) ** 2;
    ssTot += (yArr[i] - yBar) ** 2;
  }
  const rSquared = ssTot === 0 ? null : 1 - ssRes / ssTot;
  return { slope, intercept, rSquared, n: pairs.length };
}

/**
 * Pure transformation: take already-parsed CSV rows and return {students, stats}.
 *
 * Factored out of loadAndProcessData() so the pipeline can run in node
 * (where fetch isn't available) — see scripts/verify-stats.mjs.
 *
 * @param {Array<object>} parsedRows — output of Papa.parse(...).data
 * @returns {{students, stats}}
 */
export function processStudentRows(parsedRows) {
  // Step 1: initial filter — must have subject_id, TotalSleepTime, term_gpa.
  const kept = parsedRows.filter((d) => (
    d != null
    && d.subject_id != null
    && d.TotalSleepTime != null
    && !Number.isNaN(d.TotalSleepTime)
    && d.term_gpa != null
    && !Number.isNaN(d.term_gpa)
  ));

  // Step 2: compute winsorization threshold for rawMssd at p95.
  //
  // bedtime_mssd has an extreme right tail — a handful of students with
  // chronic insomnia produce values roughly 10x the median. Without clipping,
  // those few rows would each occupy their own quartile in the consistency
  // scale and compress the other 600+ students into one bucket. Clipping at
  // the 95th percentile preserves the rank order of the affected students
  // while preventing one observation from defining its own quartile. We
  // choose 95th rather than a more aggressive cutoff (e.g. 90th) to keep the
  // treatment conservative — fewer than ~30 students are touched.
  const mssdSorted = kept
    .map((d) => d.bedtime_mssd)
    .filter((v) => v != null && !Number.isNaN(v))
    .sort((a, b) => a - b);
  const mssdP95 = mssdSorted.length > 0 ? percentile(mssdSorted, 0.95) : null;

  // Step 3: build sorted reference arrays (winsorized) for quartile bucketing.
  const winsorizedMssd = kept
    .map((d) => {
      const v = d.bedtime_mssd;
      if (v == null || Number.isNaN(v)) return null;
      return mssdP95 != null ? Math.min(v, mssdP95) : v;
    })
    .filter((v) => v != null)
    .sort((a, b) => a - b);

  const midpointsSorted = kept
    .map((d) => d.midpoint_sleep)
    .filter((v) => v != null && !Number.isNaN(v))
    .sort((a, b) => a - b);

  // Step 4: run OLS for termGpa ~ cumGpa on the kept population.
  const cumGpaXs = kept.map((d) => (d.cum_gpa == null || Number.isNaN(d.cum_gpa) ? null : d.cum_gpa));
  const termGpaYs = kept.map((d) => (d.term_gpa == null || Number.isNaN(d.term_gpa) ? null : d.term_gpa));
  const cumReg = linearRegression(cumGpaXs, termGpaYs);

  // Step 5: build student objects.
  const students = kept.map((d) => {
    const sleepHours = d.TotalSleepTime / 60;
    const napHours = (d.daytime_sleep != null && !Number.isNaN(d.daytime_sleep))
      ? d.daytime_sleep / 60
      : null;
    const rawMssd = (d.bedtime_mssd != null && !Number.isNaN(d.bedtime_mssd))
      ? d.bedtime_mssd
      : null;
    const rawMidpoint = (d.midpoint_sleep != null && !Number.isNaN(d.midpoint_sleep))
      ? d.midpoint_sleep
      : null;
    const fracNightsWithData = (d.frac_nights_with_data != null && !Number.isNaN(d.frac_nights_with_data))
      ? d.frac_nights_with_data
      : null;
    const cumGpa = (d.cum_gpa != null && !Number.isNaN(d.cum_gpa)) ? d.cum_gpa : null;
    const termGpa = d.term_gpa;
    const termUnits = (d.term_units != null && !Number.isNaN(d.term_units)) ? d.term_units : null;

    // Residual GPA = termGpa - (slope * cumGpa + intercept).
    let residualGpa = null;
    if (cumReg.slope != null && cumReg.intercept != null && cumGpa != null && termGpa != null) {
      residualGpa = termGpa - (cumReg.slope * cumGpa + cumReg.intercept);
    }

    // Consistency bucket from winsorized rawMssd quartiles.
    let consistencyBucket = null;
    if (rawMssd != null) {
      const winsorized = mssdP95 != null ? Math.min(rawMssd, mssdP95) : rawMssd;
      const qi = quartileIndex(winsorizedMssd, winsorized);
      if (qi != null) consistencyBucket = CONSISTENCY_LABELS[qi];
    }

    // Chronotype bucket from raw midpoint quartiles (lowest midpoint = earliest).
    let chronotypeBucket = null;
    if (rawMidpoint != null) {
      const qi = quartileIndex(midpointsSorted, rawMidpoint);
      if (qi != null) chronotypeBucket = CHRONOTYPE_LABELS[qi];
    }

    const cohort = d.cohort || '';
    const cohortLabel = COHORT_LABELS[cohort] || (d.study != null ? `Study ${d.study}` : 'Unknown');

    return {
      id: d.subject_id,
      study: d.study,
      cohort,
      cohortLabel,
      gender: decodeGender(d.demo_gender),
      race: decodeRace(d.demo_race),
      firstGen: decodeFirstGen(d.demo_firstgen),
      sleepHours,
      napHours,
      rawMssd,
      rawMidpoint,
      fracNightsWithData,
      cumGpa,
      termGpa,
      termUnits,
      residualGpa,
      consistencyBucket,
      chronotypeBucket,
      gpaBucket: gpaBucket(termGpa),
    };
  });

  // Step 6: stats object.
  const sleepHoursArr = students.map((s) => s.sleepHours);
  const termGpaArr = students.map((s) => s.termGpa);
  const hoursReg = linearRegression(sleepHoursArr, termGpaArr);

  const stats = {
    n: students.length,
    slopeHoursOnGpa: hoursReg.slope,
    interceptHoursOnGpa: hoursReg.intercept,
    rSquaredHoursOnGpa: hoursReg.rSquared,
    slopeCumGpa: cumReg.slope,
    interceptCumGpa: cumReg.intercept,
    rSquaredCumGpa: cumReg.rSquared,
    sleepHoursMean: d3Mean(sleepHoursArr) ?? null,
    sleepHoursSd: d3Deviation(sleepHoursArr) ?? null,
    termGpaMean: d3Mean(termGpaArr) ?? null,
    termGpaSd: d3Deviation(termGpaArr) ?? null,
  };

  return { students, stats };
}

export async function loadAndProcessData() {
  const response = await fetch('/cmu-sleep.csv');
  const csvText = await response.text();

  const parsed = Papa.parse(csvText, {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: true,
  });

  return processStudentRows(parsed.data);
}

/*
DEV SANITY
Expected shape of loadAndProcessData() resolved value:
{
  students: Array<{
    id, study, cohort, cohortLabel,
    gender, race, firstGen,
    sleepHours, napHours, rawMssd, rawMidpoint, fracNightsWithData,
    cumGpa, termGpa, termUnits, residualGpa,
    consistencyBucket, chronotypeBucket, gpaBucket
  }>,  // length > 600 for the CMU dataset
  stats: {
    n, slopeHoursOnGpa, interceptHoursOnGpa, rSquaredHoursOnGpa,
    slopeCumGpa, interceptCumGpa, rSquaredCumGpa,
    sleepHoursMean, sleepHoursSd, termGpaMean, termGpaSd
  }
}
*/
