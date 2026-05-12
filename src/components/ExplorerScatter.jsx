import { useEffect, useMemo, useRef, useState } from 'react';
import {
  scaleLinear,
  axisBottom,
  axisLeft,
  select,
  format as d3Format,
  extent as d3Extent,
  easeCubicInOut,
  area as d3Area,
  curveMonotoneX,
  quadtree as d3Quadtree,
  pointer as d3Pointer,
} from 'd3';
import { bootstrapSlope, confidenceBand } from '../data/stats.js';
import './ExplorerScatter.css';

const MARGIN = { top: 56, right: 32, bottom: 64, left: 64 };

// Reduced motion check. Returns 0 if user prefers reduced motion, else `dur`.
function durationOr(dur) {
  if (typeof window === 'undefined' || !window.matchMedia) return dur;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : dur;
}

// Linear-interpolated percentile over a sorted-ascending array.
function percentileSortedAsc(sortedAsc, p) {
  if (sortedAsc.length === 0) return null;
  if (sortedAsc.length === 1) return sortedAsc[0];
  const idx = (sortedAsc.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedAsc[lo];
  return sortedAsc[lo] * (hi - idx) + sortedAsc[hi] * (idx - lo);
}

// Round a positive number up to a "clean" upper-bound suitable for an axis tick.
// Picks a step size on the same order of magnitude and ceil-divides.
function ceilToCleanStep(value) {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(value)));
  const norm = value / mag;
  let step;
  if (norm <= 1) step = 0.2;
  else if (norm <= 2) step = 0.5;
  else if (norm <= 5) step = 1;
  else step = 2;
  step *= mag;
  return Math.ceil(value / step) * step;
}

// Compute a symmetric residual Y-domain that pads 10% beyond actual extent.
function computeResidualDomain(students) {
  const vals = students
    .map((s) => s.residualGpa)
    .filter((v) => v != null && !Number.isNaN(v));
  if (vals.length === 0) return [-1.2, 1.2];
  const [lo, hi] = d3Extent(vals);
  const reach = Math.max(Math.abs(lo), Math.abs(hi)) * 1.1;
  return [-reach, reach];
}

// Per-axis configuration. xField is the key on the (possibly augmented) student
// shape that the regression and the dot's x-position read from.
function axisConfig(xAxis) {
  switch (xAxis) {
    case 'sleepHours':
      return {
        xField: 'sleepHours',
        domain: [4, 10],
        tickFormat: (d) => `${d}h`,
        label: 'Average nightly sleep (hours)',
        ticks: 7,
        dynamicDomain: false,
      };
    case 'consistency':
      return {
        xField: 'rawMssd',
        domain: null, // computed dynamically from p95
        tickFormat: d3Format('.2f'),
        label: 'Bedtime variability — lower is more consistent',
        ticks: 6,
        dynamicDomain: true,
      };
    case 'timing':
      return {
        xField: 'midpointHours',
        domain: [3, 9],
        tickFormat: (d) => `${d}am`,
        label: 'Sleep midpoint (hour of the morning)',
        ticks: 7,
        dynamicDomain: false,
      };
    case 'naps':
      return {
        xField: 'napHours',
        domain: [0, 3],
        tickFormat: (d) => `${d}h`,
        label: 'Daytime sleep / naps (hours)',
        ticks: 7,
        dynamicDomain: false,
      };
    default:
      return {
        xField: 'sleepHours',
        domain: [4, 10],
        tickFormat: (d) => `${d}h`,
        label: 'Average nightly sleep (hours)',
        ticks: 7,
        dynamicDomain: false,
      };
  }
}

// --- Table formatters: mirror StudentDetailCard's conventions so the table
// view stays consistent with the side-panel detail card. ---

// Format a number to the given decimals, em-dash for missing values.
function formatDecimal(value, decimals) {
  if (value == null || Number.isNaN(value)) return '—';
  return value.toFixed(decimals);
}

// Format a residual GPA: signed, two decimals, unicode minus for negatives.
function formatResidualCell(value) {
  if (value == null || Number.isNaN(value)) return '—';
  const abs = Math.abs(value).toFixed(2);
  if (value < 0) return `−${abs}`;
  return `+${abs}`;
}

// Compose the demographics column from gender, firstGen, race. Drops blanks
// and "Unknown" so the cell stays clean.
function formatDemographics(student) {
  const firstGenLabel = (() => {
    if (student.firstGen === 'Yes') return '1st gen';
    if (student.firstGen === 'No') return 'Continuing-gen';
    return null;
  })();
  const raceLabel = (() => {
    if (student.race === 'Underrepresented') return 'Underrepresented';
    if (student.race === 'Non-underrepresented') return 'Non-URM';
    return null;
  })();
  const parts = [student.gender, firstGenLabel, raceLabel].filter(
    (p) => p != null && p !== '' && p !== 'Unknown',
  );
  if (parts.length === 0) return '—';
  return parts.join(' · ');
}

// Build the alt text for the SVG given the current axis selection and N.
function altTextForAxis(xAxis, n) {
  const dim = (() => {
    switch (xAxis) {
      case 'sleepHours': return 'average nightly sleep (hours)';
      case 'consistency': return 'bedtime variability';
      case 'timing': return 'sleep midpoint (hour of morning)';
      case 'naps': return 'daytime nap hours';
      default: return 'sleep dimension';
    }
  })();
  return (
    `Interactive scatter chart of ${n} college freshmen. ` +
    `Horizontal axis is ${dim}. Vertical axis is residual term GPA — ` +
    `above or below what entering GPA predicted. ` +
    `A regression line and shaded 95% bootstrap confidence band are drawn ` +
    `through the cloud. Hover or click a dot to inspect that student.`
  );
}

export default function ExplorerScatter({
  students,
  xAxis,
  onHoverStudent,
  onSelectStudent,
  hoveredId,
  pinnedId,
}) {
  const wrapRef = useRef(null);
  const svgRef = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [showTable, setShowTable] = useState(false);

  // Responsive sizing — chart fills the wrapper width.
  useEffect(() => {
    if (!wrapRef.current) return;
    const el = wrapRef.current;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const width = rect.width;
      if (width <= 0) return;
      const viewportCap = window.innerHeight * 0.65;
      const aspectCap = width * 0.55;
      const height = Math.max(420, Math.min(viewportCap, aspectCap));
      setSize({ width, height });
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

  const innerWidth = Math.max(0, size.width - MARGIN.left - MARGIN.right);
  const innerHeight = Math.max(0, size.height - MARGIN.top - MARGIN.bottom);

  // Augment each student with a derived `midpointHours` field so the timing
  // axis and the regression both read from the same key.
  const augmented = useMemo(() => {
    if (!students) return [];
    return students.map((s) => ({
      ...s,
      midpointHours:
        s.rawMidpoint == null || Number.isNaN(s.rawMidpoint)
          ? null
          : s.rawMidpoint / 60,
    }));
  }, [students]);

  const config = useMemo(() => axisConfig(xAxis), [xAxis]);

  // Dynamic consistency domain — clipped to the 95th percentile of rawMssd
  // so heavy outliers don't flatten the visible cloud.
  const dynamicConsistencyMax = useMemo(() => {
    if (!config.dynamicDomain) return null;
    const vals = augmented
      .map((s) => s.rawMssd)
      .filter((v) => v != null && !Number.isNaN(v))
      .sort((a, b) => a - b);
    if (vals.length === 0) return 1;
    const p95 = percentileSortedAsc(vals, 0.95);
    return ceilToCleanStep(p95);
  }, [augmented, config.dynamicDomain]);

  const xDomain = useMemo(() => {
    if (config.dynamicDomain) return [0, dynamicConsistencyMax ?? 1];
    return config.domain;
  }, [config, dynamicConsistencyMax]);

  // Visible students for the current axis: drop those whose x-field is null/NaN
  // and (for consistency) those above the p95 cap.
  const visible = useMemo(() => {
    return augmented.filter((s) => {
      const v = s[config.xField];
      if (v == null || Number.isNaN(v)) return false;
      if (config.dynamicDomain && v > xDomain[1]) return false;
      return true;
    });
  }, [augmented, config, xDomain]);

  // Symmetric residual Y-domain over the visible set so the axis tracks the
  // current filter. Using `visible` (not `augmented`) here means the y-axis
  // is honest about what the reader can actually see.
  const yDomain = useMemo(() => computeResidualDomain(visible), [visible]);

  // Bootstrap regression + 95% CI band. Memoized on (students, xAxis) so we
  // only recompute when the dataset or axis selection changes — not on hover.
  const regression = useMemo(() => {
    if (visible.length === 0) return null;
    return bootstrapSlope(visible, config.xField, 'residualGpa');
  }, [visible, config.xField]);

  const band = useMemo(() => {
    if (visible.length === 0) return null;
    const [lo, hi] = xDomain;
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) return null;
    const N = 60;
    const xs = Array.from({ length: N }, (_, i) =>
      lo + (i / (N - 1)) * (hi - lo),
    );
    return confidenceBand(visible, config.xField, 'residualGpa', xs);
  }, [visible, config.xField, xDomain]);

  // Main D3 imperative effect. Handles axes, dots, regression, and band.
  useEffect(() => {
    if (!svgRef.current || innerWidth <= 0 || innerHeight <= 0) return;
    if (visible.length === 0) return;

    const svg = select(svgRef.current);
    const root = svg.select('g.root');

    // --- Scales -----------------------------------------------------------
    const xScale = scaleLinear().domain(xDomain).range([0, innerWidth]).nice();
    const yScale = scaleLinear().domain(yDomain).range([innerHeight, 0]).nice();

    const dur = durationOr(500);

    // --- Axes -------------------------------------------------------------
    const xAxisGen = axisBottom(xScale)
      .ticks(config.ticks)
      .tickFormat(config.tickFormat)
      .tickSize(-innerHeight);

    const yTickFormatter = (d) => {
      if (d === 0) return '0';
      const fixed = d3Format('.1f')(Math.abs(d));
      return d >= 0 ? `+${fixed}` : `−${fixed}`;
    };

    const yAxisGen = axisLeft(yScale)
      .ticks(5)
      .tickFormat(yTickFormatter)
      .tickSize(-innerWidth);

    const xAxisG = root.select('g.x-axis').attr('transform', `translate(0, ${innerHeight})`);
    const yAxisG = root.select('g.y-axis');

    xAxisG.transition().duration(dur).ease(easeCubicInOut).call(xAxisGen);
    yAxisG.transition().duration(dur).ease(easeCubicInOut).call(yAxisGen);

    const styleAxes = (sel) => {
      sel.selectAll('.domain').attr('stroke', 'var(--ink-60)');
      sel.selectAll('.tick line')
        .attr('stroke', 'var(--ink-30)')
        .attr('shape-rendering', 'crispEdges');
      sel.selectAll('.tick text')
        .attr('fill', 'var(--ink-60)')
        .attr('font-family', 'var(--font-mono)')
        .attr('font-size', 12);
    };
    requestAnimationFrame(() => {
      styleAxes(xAxisG);
      styleAxes(yAxisG);
    });

    // --- Axis labels -----------------------------------------------------
    root.select('text.x-axis-label')
      .attr('class', 'axis-label x-axis-label')
      .attr('x', innerWidth / 2)
      .attr('y', innerHeight + 44)
      .attr('text-anchor', 'middle')
      .text(config.label);

    root.select('text.y-axis-label')
      .attr('class', 'axis-label y-axis-label')
      .attr('transform', `translate(${-48}, ${innerHeight / 2}) rotate(-90)`)
      .attr('text-anchor', 'middle')
      .text('Residual term GPA — above or below what entering GPA predicted');

    // --- Zero reference line --------------------------------------------
    const zeroLineG = root.select('g.zero-line');
    const lineSel = zeroLineG.selectAll('line.zero').data([0]);
    lineSel.enter()
      .append('line')
      .attr('class', 'zero')
      .attr('stroke', 'var(--ink-60)')
      .attr('stroke-width', 1.5)
      .attr('stroke-dasharray', '4 6')
      .merge(lineSel)
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', yScale(0))
      .attr('y2', yScale(0));

    // --- 95% bootstrap CI band ------------------------------------------
    const bandG = root.select('g.ci-band');
    if (band) {
      const areaGen = d3Area()
        .defined((d) => d.yLow != null && d.yHigh != null)
        .x((d) => xScale(d.x))
        .y0((d) => yScale(d.yLow))
        .y1((d) => yScale(d.yHigh))
        .curve(curveMonotoneX);

      const pathSel = bandG.selectAll('path.ci-area').data([band]);
      pathSel.enter()
        .append('path')
        .attr('class', 'ci-area')
        .attr('fill', 'var(--accent)')
        .attr('fill-opacity', 0.12)
        .attr('stroke', 'none')
        .merge(pathSel)
        .attr('d', areaGen);

      bandG.style('opacity', 1);
    } else {
      bandG.style('opacity', 0);
    }

    // --- Dots ------------------------------------------------------------
    const dotFill = (s) => {
      if (s.residualGpa == null || Number.isNaN(s.residualGpa)) return 'var(--ink-30)';
      return s.residualGpa >= 0 ? 'var(--good)' : 'var(--bad)';
    };

    const dotsG = root.select('g.dots');
    const dotSel = dotsG.selectAll('circle.dot').data(visible, (d) => d.id);

    const dotEnter = dotSel.enter().append('circle')
      .attr('class', 'dot')
      .attr('cx', (d) => xScale(d[config.xField]))
      .attr('cy', (d) => yScale(d.residualGpa == null ? 0 : d.residualGpa))
      .attr('r', 3.5)
      .attr('stroke', 'var(--cream)')
      .attr('stroke-width', 0.5)
      .attr('fill', dotFill)
      .style('opacity', 0);

    dotEnter.merge(dotSel)
      .transition()
      .duration(dur)
      .ease(easeCubicInOut)
      .attr('cx', (d) => xScale(d[config.xField]))
      .attr('cy', (d) => yScale(d.residualGpa == null ? 0 : d.residualGpa))
      .attr('fill', dotFill);

    dotSel.exit()
      .transition()
      .duration(durationOr(300))
      .style('opacity', 0)
      .remove();

    // --- Regression line ------------------------------------------------
    const regG = root.select('g.regression');
    const regLine = regG.selectAll('line.reg').data([0]);
    const regEnter = regLine.enter().append('line')
      .attr('class', 'reg')
      .attr('stroke', 'var(--accent)')
      .attr('stroke-width', 2.25)
      .attr('stroke-linecap', 'round');

    if (regression && regression.slope != null && regression.intercept != null) {
      const [x1, x2] = xDomain;
      const y1 = regression.slope * x1 + regression.intercept;
      const y2 = regression.slope * x2 + regression.intercept;
      regEnter.merge(regLine)
        .transition()
        .duration(dur)
        .ease(easeCubicInOut)
        .attr('x1', xScale(x1))
        .attr('y1', yScale(y1))
        .attr('x2', xScale(x2))
        .attr('y2', yScale(y2))
        .style('opacity', 1);
    } else {
      regEnter.merge(regLine).style('opacity', 0);
    }
  }, [
    visible,
    xDomain,
    yDomain,
    config,
    band,
    regression,
    innerWidth,
    innerHeight,
  ]);

  // --- Highlight effect: applied on every hoveredId/pinnedId change. ---
  // Kept separate from the main effect so hovering doesn't trigger axis or
  // band recomputation. Reads the dots already in the DOM and tweaks their
  // radius / stroke / opacity to reflect highlight state.
  useEffect(() => {
    if (!svgRef.current) return;
    const svg = select(svgRef.current);
    const dots = svg.select('g.dots').selectAll('circle.dot');
    const highlightActive = hoveredId != null || pinnedId != null;

    dots
      .attr('r', (d) => {
        if (d.id === pinnedId) return 6.5;
        if (d.id === hoveredId) return 6.5;
        return 3.5;
      })
      .attr('stroke', (d) => {
        if (d.id === pinnedId) return 'var(--accent)';
        if (d.id === hoveredId) return 'var(--ink)';
        return 'var(--cream)';
      })
      .attr('stroke-width', (d) => {
        if (d.id === pinnedId) return 2;
        if (d.id === hoveredId) return 1.5;
        return 0.5;
      })
      .style('opacity', (d) => {
        if (d.id === pinnedId || d.id === hoveredId) return 1;
        if (highlightActive) return 0.25;
        return 0.55;
      });

    // Raise highlighted dots so they paint above the cloud.
    dots.filter((d) => d.id === pinnedId || d.id === hoveredId).raise();
  }, [hoveredId, pinnedId, visible]);

  // --- Mouse / click overlay ------------------------------------------
  // We use a single transparent rect + a quadtree for O(log n) nearest-dot
  // lookup. This is much cheaper than per-dot pointer-event handlers when
  // there are 600+ dots, and it gives us "click outside any dot" detection
  // for free (un-pinning when the click lands more than 30px from any dot).
  useEffect(() => {
    if (!svgRef.current || innerWidth <= 0 || innerHeight <= 0) return;
    if (visible.length === 0) return;

    const xScale = scaleLinear().domain(xDomain).range([0, innerWidth]).nice();
    const yScale = scaleLinear().domain(yDomain).range([innerHeight, 0]).nice();

    const tree = d3Quadtree()
      .x((d) => xScale(d[config.xField]))
      .y((d) => yScale(d.residualGpa == null ? 0 : d.residualGpa))
      .addAll(visible);

    const overlay = select(svgRef.current).select('rect.hover-overlay');

    const findNearest = (event) => {
      const [mx, my] = d3Pointer(event, svgRef.current);
      // Account for the root group's translate by subtracting margins.
      const px = mx - MARGIN.left;
      const py = my - MARGIN.top;
      const found = tree.find(px, py, 30);
      return { found, px, py };
    };

    const handleMove = (event) => {
      const { found } = findNearest(event);
      if (found) {
        if (found.id !== hoveredId) onHoverStudent(found.id);
      } else if (hoveredId != null) {
        onHoverStudent(null);
      }
    };

    const handleLeave = () => {
      if (hoveredId != null) onHoverStudent(null);
    };

    const handleClick = (event) => {
      const { found } = findNearest(event);
      if (found) {
        // Toggle pin: clicking the pinned dot un-pins.
        onSelectStudent(found.id === pinnedId ? null : found.id);
      } else if (pinnedId != null) {
        // Click outside any dot un-pins.
        onSelectStudent(null);
      }
    };

    overlay
      .on('mousemove', handleMove)
      .on('mouseleave', handleLeave)
      .on('click', handleClick);

    return () => {
      overlay.on('mousemove', null).on('mouseleave', null).on('click', null);
    };
  }, [
    visible,
    xDomain,
    yDomain,
    config,
    innerWidth,
    innerHeight,
    hoveredId,
    pinnedId,
    onHoverStudent,
    onSelectStudent,
  ]);

  const altText = altTextForAxis(xAxis, visible.length);

  // Sort visible students by residual GPA, descending. Nulls sink to the
  // bottom so the top of the table reads as "above-expected" performers.
  const tableRows = useMemo(() => {
    const rows = visible.slice();
    rows.sort((a, b) => {
      const av = a.residualGpa;
      const bv = b.residualGpa;
      const aBad = av == null || Number.isNaN(av);
      const bBad = bv == null || Number.isNaN(bv);
      if (aBad && bBad) return 0;
      if (aBad) return 1;
      if (bBad) return -1;
      return bv - av;
    });
    return rows;
  }, [visible]);

  return (
    <figure className="ExplorerScatter" ref={wrapRef}>
      {size.width > 0 && (
        <svg
          ref={svgRef}
          className="ExplorerScatter__svg"
          viewBox={`0 0 ${size.width} ${size.height}`}
          width={size.width}
          height={size.height}
          role="img"
          aria-label={altText}
        >
          <desc>
            Free-form scatter explorer of college freshmen plotting a chosen
            sleep dimension against residual term GPA. The X axis can be switched
            among average sleep hours, bedtime variability, sleep midpoint, and
            nap hours. Dots are interactive: hovering or clicking a dot reveals
            details about that individual student in a side panel. A regression
            line and shaded 95% bootstrap confidence band summarize the trend.
          </desc>
          <g className="root" transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
            <g className="y-axis" />
            <g className="x-axis" />
            <g className="zero-line" />
            <g className="ci-band" />
            <g className="dots" />
            <g className="regression" />
            <text className="x-axis-label" />
            <text className="y-axis-label" />
          </g>
          <rect
            className="hover-overlay"
            x={MARGIN.left}
            y={MARGIN.top}
            width={innerWidth}
            height={innerHeight}
            fill="transparent"
          />
        </svg>
      )}

      <button
        type="button"
        className="ExplorerScatter__viewToggle"
        aria-expanded={showTable}
        aria-controls="explorer-table"
        onClick={() => setShowTable((v) => !v)}
      >
        {showTable ? 'Hide table' : 'View as table'}
      </button>

      {showTable && (
        <div
          className="ExplorerScatter__tableWrap"
          id="explorer-table"
          role="region"
          aria-label="Tabular view of visible students"
        >
          {tableRows.length === 0 ? (
            <p className="ExplorerScatter__tableEmpty">
              No students match these filters.
            </p>
          ) : (
            <div className="ExplorerScatter__tableScroll">
              <table className="ExplorerScatter__table">
                <caption className="ExplorerScatter__tableCaption">
                  Visible students. Sorted by residual GPA, highest first.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Student #</th>
                    <th scope="col">Cohort</th>
                    <th scope="col">Demographics</th>
                    <th scope="col">Sleep</th>
                    <th scope="col">Consistency</th>
                    <th scope="col">Chronotype</th>
                    <th scope="col">Naps</th>
                    <th scope="col">Entering GPA</th>
                    <th scope="col">Term GPA</th>
                    <th scope="col">Residual</th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.map((s) => (
                    <tr key={s.id}>
                      <th scope="row" data-numeric="">{s.id}</th>
                      <td>{s.cohortLabel ?? '—'}</td>
                      <td>{formatDemographics(s)}</td>
                      <td data-numeric="">{formatDecimal(s.sleepHours, 1)}</td>
                      <td data-numeric="">{formatDecimal(s.rawMssd, 1)}</td>
                      <td>{s.chronotypeBucket ?? '—'}</td>
                      <td data-numeric="">{formatDecimal(s.napHours, 1)}</td>
                      <td data-numeric="">{formatDecimal(s.cumGpa, 2)}</td>
                      <td data-numeric="">{formatDecimal(s.termGpa, 2)}</td>
                      <td data-numeric="">{formatResidualCell(s.residualGpa)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
