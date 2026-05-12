import './StudentDetailCard.css';

// Format a sleep/nap hour value to one decimal with an "h" suffix.
// Returns the em-dash placeholder when the value is missing.
function formatHours(value) {
  if (value == null || Number.isNaN(value)) return '—';
  return `${value.toFixed(1)} h`;
}

// Format a GPA value to two decimals. Returns em-dash for missing values.
function formatGpa(value) {
  if (value == null || Number.isNaN(value)) return '—';
  return value.toFixed(2);
}

// Format the residual GPA as a signed two-decimal number using the unicode
// minus for negatives and an ASCII plus for non-negatives.
function formatResidual(value) {
  if (value == null || Number.isNaN(value)) return '—';
  const abs = Math.abs(value).toFixed(2);
  if (value < 0) return `−${abs}`;
  return `+${abs}`;
}

// Pick a color class for the residual based on its sign. Null residuals fall
// back to the muted ink color.
function residualColorVar(value) {
  if (value == null || Number.isNaN(value)) return 'var(--ink-60)';
  return value >= 0 ? 'var(--good)' : 'var(--bad)';
}

// Join a sequence of subhead fields with the middle-dot separator while
// dropping any null/empty entries so we never render orphaned dots.
function joinSubhead(parts) {
  return parts.filter((p) => p != null && p !== '' && p !== 'Unknown').join(' · ');
}

// Render a small chip for a categorical bucket. Returns null when the value
// is missing so the chip row stays clean.
function Chip({ label }) {
  if (label == null || label === '') return null;
  return <span className="StudentDetailCard__chip">{label}</span>;
}

function EmptyState() {
  return (
    <div className="StudentDetailCard__empty" key="empty">
      Hover or focus any dot to see that student&apos;s details.
    </div>
  );
}

function LoadedState({ student }) {
  const subhead = joinSubhead([
    student.cohortLabel,
    student.gender,
    student.firstGen === 'Yes' ? '1st gen' : (student.firstGen === 'No' ? null : null),
  ]);

  const chips = [student.consistencyBucket, student.chronotypeBucket]
    .filter((c) => c != null && c !== '');

  return (
    <div className="StudentDetailCard__body" key={`student-${student.id}`}>
      <header className="StudentDetailCard__header">
        <div className="StudentDetailCard__titleRow">
          <h3 className="StudentDetailCard__title">
            Student <span className="StudentDetailCard__id">#{student.id}</span>
          </h3>
          <span
            className="StudentDetailCard__dot"
            style={{ backgroundColor: residualColorVar(student.residualGpa) }}
            aria-hidden="true"
          />
        </div>
        {subhead && <p className="StudentDetailCard__subhead">{subhead}</p>}
      </header>

      <div className="StudentDetailCard__divider" aria-hidden="true" />

      <section className="StudentDetailCard__section">
        <h4 className="StudentDetailCard__sectionHead">Sleep</h4>
        <p className="StudentDetailCard__headline">
          <span className="StudentDetailCard__number StudentDetailCard__number--lg">
            {formatHours(student.sleepHours)}
          </span>
          <span className="StudentDetailCard__headlineLabel">nightly</span>
        </p>
        {chips.length > 0 && (
          <div className="StudentDetailCard__chips">
            {chips.map((c) => <Chip key={c} label={c} />)}
          </div>
        )}
        <p className="StudentDetailCard__naps">
          <span className="StudentDetailCard__number">{formatHours(student.napHours)}</span>
          <span className="StudentDetailCard__inlineLabel">naps</span>
        </p>
      </section>

      <section className="StudentDetailCard__section">
        <h4 className="StudentDetailCard__sectionHead">Grades</h4>
        <dl className="StudentDetailCard__rows">
          <div className="StudentDetailCard__row">
            <dt className="StudentDetailCard__rowLabel">Entering GPA</dt>
            <dd className="StudentDetailCard__number">{formatGpa(student.cumGpa)}</dd>
          </div>
          <div className="StudentDetailCard__row">
            <dt className="StudentDetailCard__rowLabel">Term GPA</dt>
            <dd className="StudentDetailCard__number">{formatGpa(student.termGpa)}</dd>
          </div>
          <div className="StudentDetailCard__row">
            <dt className="StudentDetailCard__rowLabel">Residual</dt>
            <dd
              className="StudentDetailCard__number"
              style={{ color: residualColorVar(student.residualGpa) }}
            >
              {formatResidual(student.residualGpa)}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

/**
 * StudentDetailCard
 *
 * Editorial-style profile card showing one focused student's sleep & grade
 * stats. Renders an empty prompt when no student is focused. The inner
 * content is keyed by `student?.id ?? 'empty'` so React unmount/remount
 * triggers the CSS opacity transition for a clean cross-fade. The outer
 * wrapper is a polite live region so screen-readers announce hover changes.
 */
export default function StudentDetailCard({ student }) {
  const innerKey = student?.id ?? 'empty';
  return (
    <div
      className="StudentDetailCard"
      role="region"
      aria-live="polite"
      aria-label="Student details"
    >
      <div className="StudentDetailCard__inner" key={innerKey}>
        {student == null ? <EmptyState /> : <LoadedState student={student} />}
      </div>
    </div>
  );
}
