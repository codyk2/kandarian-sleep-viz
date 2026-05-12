// Dashboard — the free explorer below the scrollytelling story.
//
// Composes four pieces: a filter bar, the main scatter (ExplorerScatter), a
// student detail card (StudentDetailCard) that surfaces on hover, and a
// permutation-test panel (HypothesisTest) for subgroup comparisons.
//
// Filter values use the sentinel `'all'` to mean "no constraint on this
// dimension" so the filter loop can short-circuit without a special case for
// unset filters. The filter loop is intentionally an early-return chain
// rather than a reducer for readability.
//
// Hovered vs. pinned: the detail card prefers a pinned student (clicked) over
// a hovered student (mouse-over). This lets a user pin a dot, then move the
// mouse off to read the card without it disappearing.
import { useMemo, useState } from 'react';
import clsx from 'clsx';
import ExplorerScatter from './ExplorerScatter';
import HypothesisTest from './HypothesisTest';
import StudentDetailCard from './StudentDetailCard';
import PracticalTranslation from './PracticalTranslation';
import './Dashboard.css';

// Filter option arrays for each select. The first entry of each is the
// sentinel `'all'` meaning "do not constrain on this dimension"; the matching
// label is shown in the dropdown when no filter is active.
const COHORT_OPTIONS = [
  { value: 'all', label: 'All cohorts' },
  { value: 'lac1', label: 'LAC 1' },
  { value: 'lac2', label: 'LAC 2' },
  { value: 'nh', label: 'NH' },
  { value: 'uw1', label: 'UW 1' },
  { value: 'uw2', label: 'UW 2' },
];

const GENDER_OPTIONS = [
  { value: 'all', label: 'All genders' },
  { value: 'Male', label: 'Male' },
  { value: 'Female', label: 'Female' },
];

const FIRSTGEN_OPTIONS = [
  { value: 'all', label: 'All students' },
  { value: 'No', label: 'Continuing-gen' },
  { value: 'Yes', label: 'First-gen' },
];

const CHRONOTYPE_OPTIONS = [
  { value: 'all', label: 'All chronotypes' },
  { value: 'Early bird', label: 'Early bird' },
  { value: 'Morning', label: 'Morning' },
  { value: 'Evening', label: 'Evening' },
  { value: 'Night owl', label: 'Night owl' },
];

const X_AXIS_OPTIONS = [
  { value: 'sleepHours', label: 'Sleep hours' },
  { value: 'consistency', label: 'Consistency' },
  { value: 'timing', label: 'Chronotype' },
  { value: 'naps', label: 'Naps' },
];

const DEFAULT_FILTERS = {
  cohort: 'all',
  gender: 'all',
  firstGen: 'all',
  chronotype: 'all',
};

export default function Dashboard({ students }) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [xAxis, setXAxis] = useState('sleepHours');
  const [hoveredId, setHoveredId] = useState(null);
  const [pinnedId, setPinnedId] = useState(null);

  const filtered = useMemo(() => students.filter((s) => {
    if (filters.cohort !== 'all' && s.cohort !== filters.cohort) return false;
    if (filters.gender !== 'all' && s.gender !== filters.gender) return false;
    if (filters.firstGen !== 'all' && s.firstGen !== filters.firstGen) return false;
    if (filters.chronotype !== 'all' && s.chronotypeBucket !== filters.chronotype) return false;
    return true;
  }), [students, filters]);

  const focusedStudent = useMemo(() => {
    const id = pinnedId ?? hoveredId;
    if (id == null) return null;
    return students.find((s) => s.id === id) ?? null;
  }, [students, hoveredId, pinnedId]);

  const updateFilter = (key) => (e) => {
    setFilters((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setPinnedId(null);
  };

  const filtersActive = Object.values(filters).some((v) => v !== 'all');

  return (
    <section className="Dashboard" aria-label="Explore 634 students">
      <div className="Dashboard__inner container">
        <header className="Dashboard__header">
          <h2 className="Dashboard__title">Explore the data yourself</h2>
          <p className="Dashboard__subtitle">
            <span className="Dashboard__count" data-numeric>{filtered.length}</span>
            {' of '}
            <span className="Dashboard__count" data-numeric>{students.length}</span>
            {' students match'}
          </p>
        </header>

        <div className="Dashboard__controls" role="group" aria-label="Filters">
          <label className="Dashboard__filter">
            <span className="Dashboard__filterLabel">Cohort</span>
            <select value={filters.cohort} onChange={updateFilter('cohort')}>
              {COHORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>

          <label className="Dashboard__filter">
            <span className="Dashboard__filterLabel">Gender</span>
            <select value={filters.gender} onChange={updateFilter('gender')}>
              {GENDER_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>

          <label className="Dashboard__filter">
            <span className="Dashboard__filterLabel">First-gen</span>
            <select value={filters.firstGen} onChange={updateFilter('firstGen')}>
              {FIRSTGEN_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>

          <label className="Dashboard__filter">
            <span className="Dashboard__filterLabel">Chronotype</span>
            <select value={filters.chronotype} onChange={updateFilter('chronotype')}>
              {CHRONOTYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </label>

          {filtersActive && (
            <button
              type="button"
              className="Dashboard__reset"
              onClick={resetFilters}
            >
              Reset
            </button>
          )}

          <div
            className="Dashboard__xAxisGroup"
            role="radiogroup"
            aria-label="X axis dimension"
          >
            <span className="Dashboard__filterLabel">X axis</span>
            <div className="Dashboard__xAxisChips">
              {X_AXIS_OPTIONS.map((o) => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={xAxis === o.value}
                  className={clsx(
                    'Dashboard__xAxisChip',
                    xAxis === o.value && 'is-active',
                  )}
                  onClick={() => setXAxis(o.value)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="Dashboard__empty">
            <p>No students match these filters.</p>
            <button type="button" className="Dashboard__reset" onClick={resetFilters}>
              Reset filters
            </button>
          </div>
        ) : (
          <>
            <div className="Dashboard__translation">
              <PracticalTranslation students={filtered} />
            </div>

            <div className="Dashboard__charts">
              <div className="Dashboard__main">
                <ExplorerScatter
                  students={filtered}
                  xAxis={xAxis}
                  onHoverStudent={setHoveredId}
                  onSelectStudent={(id) =>
                    setPinnedId((prev) => (prev === id ? null : id))
                  }
                  hoveredId={hoveredId}
                  pinnedId={pinnedId}
                />
              </div>
              <aside className="Dashboard__sidebar">
                <StudentDetailCard student={focusedStudent} />
              </aside>
            </div>

            <div className="Dashboard__ridgeline">
              <h3 className="Dashboard__sectionTitle">
                Is the difference real? A permutation test
              </h3>
              <HypothesisTest students={filtered} />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
