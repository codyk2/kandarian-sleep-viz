import { useMemo } from 'react';
import { bootstrapSlope, practicalTranslation } from '../data/stats.js';
import './PracticalTranslation.css';

// Minimum sample size below which the bootstrap CI is too noisy to be a
// useful editorial translation. Picked to match the threshold used elsewhere
// in the project for "confident enough to write a sentence about."
const MIN_N_FOR_TRANSLATION = 30;

// Format the bare slope value for the headline (e.g. "+0.077"). Uses the
// unicode minus for negatives so it lines up visually with the CI bounds
// formatted by `formatBound`. The slope is rounded to three decimals to
// match `practicalTranslation`'s formatting.
function formatSlope(value) {
  if (value == null || Number.isNaN(value)) return '—';
  const abs = Math.abs(value).toFixed(3);
  if (value < 0) return `−${abs}`;
  return `+${abs}`;
}

// Format a CI bound the same way `formatSlope` does, but with two decimals
// to keep the bracketed range compact at the small font size.
function formatBound(value) {
  if (value == null || Number.isNaN(value)) return '—';
  const abs = Math.abs(value).toFixed(2);
  if (value < 0) return `−${abs}`;
  return `+${abs}`;
}

// Pick the headline color. Positive slope reads as a "good" effect (more
// sleep -> better grades), negative as "bad". Null/zero slopes fall through
// to the muted ink so the headline never feels editorialized when there's
// nothing to say.
function slopeColorVar(value) {
  if (value == null || Number.isNaN(value) || value === 0) return 'var(--ink-60)';
  return value >= 0 ? 'var(--good)' : 'var(--bad)';
}

function LowNState({ n }) {
  return (
    <p className="PracticalTranslation__lowN" key={`lowN-${n}`}>
      Filter narrowed to {n} student{n === 1 ? '' : 's'} — too few for a
      confident translation. Loosen filters to see the practical impact.
    </p>
  );
}

function NullSlopeState() {
  return (
    <p className="PracticalTranslation__lowN" key="nullSlope">
      Not enough valid sleep + GPA data to compute a slope.
    </p>
  );
}

function LoadedState({ result, translation }) {
  return (
    <>
      <div className="PracticalTranslation__numberBlock">
        <div
          className="PracticalTranslation__number"
          style={{ color: slopeColorVar(result.slope) }}
        >
          {formatSlope(result.slope)}
        </div>
        <div className="PracticalTranslation__unit">GPA per hour</div>
        <div className="PracticalTranslation__ci">
          95% CI [{formatBound(result.ciLow)}, {formatBound(result.ciHigh)}]
        </div>
      </div>
      <div className="PracticalTranslation__proseBlock">
        <p className="PracticalTranslation__prose">{translation.prose}</p>
        <p className="PracticalTranslation__caveat">
          Based on N = {result.n} students
        </p>
      </div>
    </>
  );
}

/**
 * PracticalTranslation
 *
 * Editorial card that turns the residual-GPA-vs-sleep slope into a sentence
 * a reader can use. Recomputes the slope on every change to `students`, so
 * filtering the dataset upstream re-renders the prose in place.
 *
 * The inner content is keyed by the [slope, n] tuple so that whenever those
 * change, React unmounts the previous block and the CSS keyframe re-runs,
 * giving a 300ms cross-fade. Reduced-motion users skip the animation via the
 * media query in the stylesheet.
 *
 * Three rendering states:
 *   - n < MIN_N_FOR_TRANSLATION    → low-N italic fallback
 *   - slope == null (no valid data) → null-slope fallback
 *   - otherwise                     → big number + prose translation
 */
export default function PracticalTranslation({ students }) {
  const { result, translation } = useMemo(() => {
    const r = bootstrapSlope(students, 'sleepHours', 'residualGpa');
    const t = practicalTranslation(r.slope);
    return { result: r, translation: t };
  }, [students]);

  const lowN = result.n < MIN_N_FOR_TRANSLATION;
  const nullSlope = result.slope == null;

  let stateKey;
  let body;
  if (lowN) {
    stateKey = `lowN-${result.n}`;
    body = <LowNState n={result.n} />;
  } else if (nullSlope) {
    stateKey = 'nullSlope';
    body = <NullSlopeState />;
  } else {
    stateKey = `slope-${result.slope.toFixed(4)}-n-${result.n}`;
    body = <LoadedState result={result} translation={translation} />;
  }

  return (
    <section
      className="PracticalTranslation"
      role="region"
      aria-live="polite"
      aria-label="Practical translation of the residual sleep slope"
    >
      <div className="PracticalTranslation__inner" key={stateKey}>
        {body}
      </div>
    </section>
  );
}
