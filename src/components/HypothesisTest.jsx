// HypothesisTest — a permutation test panel for subgroup comparisons.
//
// For each comparison, we shuffle the group labels thousands of times,
// recompute the difference in means under each shuffle, and plot the
// resulting null distribution as a histogram. The observed difference is
// drawn as a dashed vertical line; bars in either tail beyond the observed
// magnitude are highlighted to make the p-region readable by eye.
//
// The test is two-sided (H_A: mu_A − mu_B ≠ 0), so the observed line and
// its mirror about zero are both drawn — the highlighted region is
// |x| ≥ |observed|.
//
// Implementation note: the shuffle loop and p-value calculation live in
// `extractGroups()` and `permutationTest()` in src/data/stats.js. This
// component is purely presentation + interaction.
import { useEffect, useMemo, useRef, useState } from 'react';
import { scaleLinear, bin as d3Bin, max as d3Max } from 'd3';
import clsx from 'clsx';
import { extractGroups, permutationTest } from '../data/stats.js';
import './HypothesisTest.css';

const MARGIN = { top: 24, right: 32, bottom: 64, left: 56 };
const CHART_HEIGHT = 300;
// Minimum sample size per group before we even attempt a test. Below this,
// the permutation distribution becomes too coarse to give a stable p-value
// and we show a "loosen filters" message instead of a misleading chart.
const MIN_GROUP_N = 10;
// Two-sided significance level. The conclusion text and bar highlights both
// key off this threshold.
const ALPHA = 0.05;

// The 2x2 of comparisons surfaced in the panel: two outcomes (sleep, GPA)
// crossed with two demographic splits (gender, first-gen). The pairing is
// principled rather than arbitrary — sleep and GPA are the project's two
// outcome variables, and these are the two demographic splits the original
// PNAS paper analyzes.
const COMPARISONS = [
  {
    value: 'sleepByGender',
    label: 'Sleep by gender',
    groupKey: 'gender',
    valueKey: 'sleepHours',
    labelA: 'Male',
    labelB: 'Female',
    valueName: 'sleep',
    unit: 'hours',
  },
  {
    value: 'gpaByGender',
    label: 'GPA by gender',
    groupKey: 'gender',
    valueKey: 'termGpa',
    labelA: 'Male',
    labelB: 'Female',
    valueName: 'GPA',
    unit: 'points',
  },
  {
    value: 'sleepByFirstGen',
    label: 'Sleep by first-gen',
    groupKey: 'firstGen',
    valueKey: 'sleepHours',
    labelA: 'Yes',
    labelB: 'No',
    valueName: 'sleep',
    unit: 'hours',
    displayA: 'First-gen',
    displayB: 'Continuing-gen',
  },
  {
    value: 'gpaByFirstGen',
    label: 'GPA by first-gen',
    groupKey: 'firstGen',
    valueKey: 'termGpa',
    labelA: 'Yes',
    labelB: 'No',
    valueName: 'GPA',
    unit: 'points',
    displayA: 'First-gen',
    displayB: 'Continuing-gen',
  },
];

function formatDiff(value) {
  if (value == null || Number.isNaN(value)) return '—';
  const abs = Math.abs(value).toFixed(3);
  return value < 0 ? `−${abs}` : `+${abs}`;
}

function formatP(p) {
  if (p == null) return '—';
  if (p === 0) return '< 0.001';
  if (p < 0.001) return '< 0.001';
  return p.toFixed(3);
}

export default function HypothesisTest({ students }) {
  const [comparison, setComparison] = useState('sleepByGender');
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!wrapRef.current) return;
    const el = wrapRef.current;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) setWidth(rect.width);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const config = useMemo(
    () => COMPARISONS.find((c) => c.value === comparison) || COMPARISONS[0],
    [comparison],
  );

  const nameA = config.displayA || config.labelA;
  const nameB = config.displayB || config.labelB;

  const testResult = useMemo(() => {
    const { a, b } = extractGroups(
      students, config.groupKey, config.valueKey, config.labelA, config.labelB,
    );
    if (a.length < MIN_GROUP_N || b.length < MIN_GROUP_N) {
      return { tooFew: true, nA: a.length, nB: b.length };
    }
    return permutationTest(a, b);
  }, [students, config]);

  const bins = useMemo(() => {
    if (testResult.tooFew || !testResult.nullDist || testResult.nullDist.length === 0) return [];
    return d3Bin().thresholds(30)(testResult.nullDist);
  }, [testResult]);

  const innerWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const innerHeight = Math.max(0, CHART_HEIGHT - MARGIN.top - MARGIN.bottom);

  const xScale = useMemo(() => {
    if (bins.length === 0 || innerWidth <= 0) return null;
    const lo = bins[0].x0;
    const hi = bins[bins.length - 1].x1;
    const pad = (hi - lo) * 0.08;
    const obs = testResult.observedDiff != null ? Math.abs(testResult.observedDiff) : 0;
    return scaleLinear()
      .domain([Math.min(lo, -obs) - pad, Math.max(hi, obs) + pad])
      .range([0, innerWidth]);
  }, [bins, testResult, innerWidth]);

  const yScale = useMemo(() => {
    if (bins.length === 0 || innerHeight <= 0) return null;
    const maxCount = d3Max(bins, (b) => b.length) || 1;
    return scaleLinear().domain([0, maxCount]).range([innerHeight, 0]).nice();
  }, [bins, innerHeight]);

  const xTicks = useMemo(() => {
    if (!xScale) return [];
    return xScale.ticks(7);
  }, [xScale]);

  const reject = testResult.pValue != null && testResult.pValue < ALPHA;
  const absObs = testResult.observedDiff != null ? Math.abs(testResult.observedDiff) : 0;

  const descText = useMemo(() => {
    if (testResult.tooFew) return 'Not enough data to run permutation test.';
    if (testResult.observedDiff == null) return 'Permutation test null distribution.';
    const verb = reject ? 'reject' : 'fail to reject';
    return `Histogram of ${testResult.nIter} permuted differences in mean ${config.valueName} between ${nameA} and ${nameB}. Observed difference: ${testResult.observedDiff.toFixed(3)}. p-value: ${formatP(testResult.pValue)}. At α = ${ALPHA}, we ${verb} H₀.`;
  }, [testResult, config, nameA, nameB, reject]);

  if (testResult.tooFew) {
    return (
      <figure className="HypothesisTest" ref={wrapRef}>
        <div className="HypothesisTest__controls" role="radiogroup" aria-label="Comparison">
          {COMPARISONS.map((c) => (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={comparison === c.value}
              className={clsx('HypothesisTest__chip', comparison === c.value && 'is-active')}
              onClick={() => setComparison(c.value)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <p className="HypothesisTest__lowN">
          One group has fewer than {MIN_GROUP_N} students
          {' '}(n<sub>{nameA}</sub> = {testResult.nA}, n<sub>{nameB}</sub> = {testResult.nB}).
          Loosen filters to run the permutation test.
        </p>
      </figure>
    );
  }

  return (
    <figure className="HypothesisTest" ref={wrapRef}>
      <div className="HypothesisTest__controls" role="radiogroup" aria-label="Comparison">
        {COMPARISONS.map((c) => (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={comparison === c.value}
            className={clsx('HypothesisTest__chip', comparison === c.value && 'is-active')}
            onClick={() => setComparison(c.value)}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="HypothesisTest__hypotheses">
        <p className="HypothesisTest__h0">
          <span className="HypothesisTest__hLabel">H<sub>0</sub>:</span>{' '}
          <span className="HypothesisTest__hEq">
            &mu;<sub>{nameA}</sub> &minus; &mu;<sub>{nameB}</sub> = 0
          </span>
        </p>
        <p className="HypothesisTest__h0">
          <span className="HypothesisTest__hLabel">H<sub>A</sub>:</span>{' '}
          <span className="HypothesisTest__hEq">
            &mu;<sub>{nameA}</sub> &minus; &mu;<sub>{nameB}</sub> &ne; 0
          </span>
        </p>
      </div>

      {width > 0 && xScale && yScale && (
        <svg
          className="HypothesisTest__svg"
          viewBox={`0 0 ${width} ${CHART_HEIGHT}`}
          width={width}
          height={CHART_HEIGHT}
          role="img"
          aria-label={`Permutation test: ${config.valueName} by ${config.groupKey}`}
        >
          <desc>{descText}</desc>
          <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
            {/* Histogram bars */}
            {bins.map((bin, i) => {
              const x0 = xScale(bin.x0);
              const x1 = xScale(bin.x1);
              const barW = Math.max(0, x1 - x0 - 1);
              const barH = innerHeight - yScale(bin.length);
              const midpoint = (bin.x0 + bin.x1) / 2;
              const inPRegion = Math.abs(midpoint) >= absObs;
              return (
                <rect
                  key={i}
                  x={x0 + 0.5}
                  y={yScale(bin.length)}
                  width={barW}
                  height={barH}
                  fill={inPRegion ? 'var(--accent)' : 'var(--dot)'}
                  fillOpacity={inPRegion ? 0.55 : 0.35}
                />
              );
            })}

            {/* Zero reference line */}
            <line
              x1={xScale(0)}
              x2={xScale(0)}
              y1={0}
              y2={innerHeight}
              stroke="var(--ink-30)"
              strokeWidth={1}
              strokeDasharray="3 5"
            />

            {/* Observed statistic lines (two-sided) */}
            {testResult.observedDiff != null && (
              <>
                <line
                  x1={xScale(testResult.observedDiff)}
                  x2={xScale(testResult.observedDiff)}
                  y1={0}
                  y2={innerHeight}
                  stroke="var(--accent)"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                />
                <line
                  x1={xScale(-testResult.observedDiff)}
                  x2={xScale(-testResult.observedDiff)}
                  y1={0}
                  y2={innerHeight}
                  stroke="var(--accent)"
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  strokeOpacity={0.5}
                />
                <text
                  className="HypothesisTest__observedLabel"
                  x={xScale(testResult.observedDiff)}
                  y={-6}
                  textAnchor={testResult.observedDiff >= 0 ? 'start' : 'end'}
                  dx={testResult.observedDiff >= 0 ? 4 : -4}
                >
                  observed = {testResult.observedDiff.toFixed(3)}
                </text>
              </>
            )}

            {/* X axis */}
            <g transform={`translate(0, ${innerHeight})`}>
              <line x1={0} x2={innerWidth} y1={0} y2={0} stroke="var(--ink-60)" strokeWidth={1} />
              {xTicks.map((t) => (
                <g key={t} transform={`translate(${xScale(t)}, 0)`}>
                  <line y1={0} y2={4} stroke="var(--ink-60)" strokeWidth={1} />
                  <text className="HypothesisTest__tickLabel" y={18} textAnchor="middle">
                    {t.toFixed(2)}
                  </text>
                </g>
              ))}
              <text className="HypothesisTest__axisLabel" x={innerWidth / 2} y={42} textAnchor="middle">
                Difference in means (shuffled)
              </text>
            </g>

            {/* Y axis label */}
            <text
              className="HypothesisTest__axisLabel"
              transform={`translate(-38, ${innerHeight / 2}) rotate(-90)`}
              textAnchor="middle"
            >
              Count
            </text>
          </g>
        </svg>
      )}

      <div className="HypothesisTest__results" aria-live="polite">
        <div className="HypothesisTest__resultGrid">
          <div className="HypothesisTest__resultRow">
            <span className="HypothesisTest__resultLabel">Observed difference</span>
            <span
              className="HypothesisTest__resultValue"
              style={{ color: testResult.observedDiff >= 0 ? 'var(--good)' : 'var(--bad)' }}
            >
              {formatDiff(testResult.observedDiff)} {config.unit}
            </span>
          </div>
          <div className="HypothesisTest__resultRow">
            <span className="HypothesisTest__resultLabel">p-value</span>
            <span
              className="HypothesisTest__resultValue"
              style={{ color: reject ? 'var(--accent)' : 'var(--ink-60)' }}
            >
              {formatP(testResult.pValue)}
            </span>
          </div>
          <div className="HypothesisTest__resultRow">
            <span className="HypothesisTest__resultLabel">Significance level</span>
            <span className="HypothesisTest__resultValue">&alpha; = {ALPHA}</span>
          </div>
          <div className="HypothesisTest__resultRow">
            <span className="HypothesisTest__resultLabel">Sample sizes</span>
            <span className="HypothesisTest__resultValue">
              n<sub>{nameA}</sub> = {testResult.nA}, n<sub>{nameB}</sub> = {testResult.nB}
            </span>
          </div>
        </div>

        <p className={clsx('HypothesisTest__conclusion', reject && 'is-reject')}>
          {reject ? (
            <>
              At the {ALPHA} significance level, we{' '}
              <strong className="HypothesisTest__rejectWord">reject H<sub>0</sub></strong>.
              There is sufficient evidence that mean {config.valueName} differs between {nameA} and {nameB} students.
            </>
          ) : (
            <>
              At the {ALPHA} significance level, we fail to reject H<sub>0</sub>.
              There is not sufficient evidence that mean {config.valueName} differs between {nameA} and {nameB} students.
            </>
          )}
        </p>
      </div>
    </figure>
  );
}
