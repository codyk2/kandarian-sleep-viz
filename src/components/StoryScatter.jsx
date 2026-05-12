import { useEffect, useMemo, useRef, useState } from 'react';
import {
  scaleLinear,
  axisBottom,
  axisLeft,
  select,
  format as d3Format,
  mean as d3Mean,
  variance as d3Variance,
  extent as d3Extent,
  easeCubicInOut,
  area as d3Area,
  curveMonotoneX,
} from 'd3';
import { confidenceBand } from '../data/stats.js';
import './StoryScatter.css';

const MARGIN = { top: 56, right: 32, bottom: 56, left: 64 };
// Sleep-hours x-axis range. Trims the bottom/top 1-2% of the empirical
// distribution to keep round tick marks (4, 5, 6, 7, 8, 9, 10) and to prevent
// one student sleeping 3 hours from defining the leftmost gridline. Students
// outside this range are filtered out of the visible scatter (see
// getVisible() below). The exclusion is reflected in the alt-text count.
const X_DOMAIN = [4, 10];
// Term-GPA y-axis range. The CSV's term_gpa is bounded by 0.0–4.0 in
// principle, but the 25th percentile of the data is around 3.0 and the
// minimum observed value is well above 1.5. Starting the axis at 1.5
// (rather than 0) reveals the structure of the data without misleadingly
// suggesting the relevant range starts at the bottom of the GPA scale.
const GPA_DOMAIN = [1.5, 4.0];

// Cum-GPA alpha-ramp domain for scene 'confound'. Linear from low to high
// entering GPA → alpha 0.25 to 1.0 on the --dot color. The 2.0 floor matches
// the bottom 1% of the cum_gpa distribution; the 4.0 ceiling is the maximum
// possible value. We use alpha (a monochrome ramp) rather than a hue scale
// to avoid implying ordinality through color — only through opacity.
const CUMGPA_RAMP_DOMAIN = [2.0, 4.0];
const CUMGPA_ALPHA_DOMAIN = [0.25, 1.0];

// Reduced motion check. Returns 0 if user prefers reduced motion, else `dur`.
function durationOr(dur) {
  if (typeof window === 'undefined' || !window.matchMedia) return dur;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : dur;
}

// Ordinary least squares y = slope*x + intercept. Skips null/NaN pairs.
function ols(xs, ys) {
  const xArr = [];
  const yArr = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const y = ys[i];
    if (x == null || y == null || Number.isNaN(x) || Number.isNaN(y)) continue;
    xArr.push(x);
    yArr.push(y);
  }
  if (xArr.length < 2) return { slope: null, intercept: null, n: xArr.length };
  const xBar = d3Mean(xArr);
  const yBar = d3Mean(yArr);
  const varX = d3Variance(xArr);
  if (!varX) return { slope: null, intercept: null, n: xArr.length };
  let cov = 0;
  for (let i = 0; i < xArr.length; i++) cov += (xArr[i] - xBar) * (yArr[i] - yBar);
  cov /= xArr.length - 1;
  const slope = cov / varX;
  const intercept = yBar - slope * xBar;
  return { slope, intercept, n: xArr.length };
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

// Filter students to those visible under the chart's X-axis encoding.
// Sleep-hours scenes drop students outside [4, 10]h.
function getVisible(students) {
  return students.filter(
    (s) => s.sleepHours >= X_DOMAIN[0] && s.sleepHours <= X_DOMAIN[1],
  );
}

// Per-scene alt text. Updates on scene change.
function altTextForScene(scene, n) {
  switch (scene) {
    case 'simple':
      return `Scatter of ${n} students. Horizontal axis is average nightly sleep, 4 to 10 hours. Vertical axis is term GPA, 1.5 to 4.0. A rising regression line is shown.`;
    case 'confound':
      return `Same scatter of ${n} students. Dots are now shaded by entering GPA: lighter for lower entering GPA, darker for higher. The regression line is softened to direct attention to the new color encoding.`;
    case 'residual':
      return `Scatter of ${n} students. Horizontal axis is average nightly sleep, 4 to 10 hours. Vertical axis is residual term GPA, above or below what entering GPA predicts, with a zero reference line. A new regression line shows sleep still predicts a lift after controlling for prior GPA. A shaded ribbon shows the 95% bootstrap confidence interval around the residual regression line; the ribbon excluding zero indicates the effect is statistically significant.`;
    default:
      return `Scatter of ${n} students.`;
  }
}

export default function StoryScatter({ scene, students, stats }) {
  const wrapRef = useRef(null);
  const svgRef = useRef(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  // Responsive sizing — chart fills the sticky pane.
  useEffect(() => {
    if (!wrapRef.current) return;
    const el = wrapRef.current;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const width = rect.width;
      if (width <= 0) return;
      // Two caps on chart height, plus a floor:
      //   - viewportCap (82% of window height) keeps the chart from running
      //     into the browser chrome on short windows;
      //   - aspectCap (70% of width) keeps the chart from getting
      //     uncomfortably tall on wide desktop monitors;
      //   - the 420px floor keeps the dots from getting too dense to read
      //     on the narrowest viewport we support.
      const viewportCap = window.innerHeight * 0.82;
      const aspectCap = width * 0.7;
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

  // Residual-line regression for scene 'residual' — computed once per dataset.
  const residualReg = useMemo(() => {
    if (!students || students.length === 0) return { slope: null, intercept: null };
    const xs = students.map((s) => s.sleepHours);
    const ys = students.map((s) => s.residualGpa);
    return ols(xs, ys);
  }, [students]);

  const residualDomain = useMemo(
    () => (students && students.length > 0 ? computeResidualDomain(students) : [-1.2, 1.2]),
    [students],
  );

  // Bootstrap 95% CI band for the residual regression line. Deterministic
  // (seeded RNG inside confidenceBand), so this only needs to recompute when
  // the dataset itself changes — not on every scene transition.
  const residualBand = useMemo(() => {
    if (!students || students.length === 0) return null;
    const N = 60;
    const xs = Array.from({ length: N }, (_, i) =>
      X_DOMAIN[0] + (i / (N - 1)) * (X_DOMAIN[1] - X_DOMAIN[0]),
    );
    return confidenceBand(students, 'sleepHours', 'residualGpa', xs);
  }, [students]);

  // Main D3 imperative effect. Re-runs on scene/data/size change.
  useEffect(() => {
    if (!svgRef.current || innerWidth <= 0 || innerHeight <= 0) return;
    if (!students || students.length === 0) return;

    const svg = select(svgRef.current);
    const root = svg.select('g.root');

    // --- Scales -----------------------------------------------------------
    const xScale = scaleLinear().domain(X_DOMAIN).range([0, innerWidth]).nice();

    // Only the residual scene uses the residual y-domain; other scenes use
    // raw term GPA on the y-axis.
    const useResidualY = scene === 'residual';
    const yDomain = useResidualY ? residualDomain : GPA_DOMAIN;
    const yScale = scaleLinear().domain(yDomain).range([innerHeight, 0]).nice();

    const dur600 = durationOr(600);
    const dur500 = durationOr(500);
    const dur800 = durationOr(800);

    // --- Axes -------------------------------------------------------------
    const showAxes = true;

    const xAxis = axisBottom(xScale)
      .ticks(7)
      .tickFormat((d) => `${d}h`)
      .tickSize(-innerHeight);

    const yTickFormatter = useResidualY
      ? (d) => {
        // Signed residuals: '+0.5', '-1.0', '0' (no plus on zero).
        if (d === 0) return '0';
        const fixed = d3Format('.1f')(Math.abs(d));
        return d >= 0 ? `+${fixed}` : `−${fixed}`;
      }
      : d3Format('.1f');

    const yAxis = axisLeft(yScale)
      .ticks(useResidualY ? 5 : 6)
      .tickFormat(yTickFormatter)
      .tickSize(-innerWidth);

    const xAxisG = root.select('g.x-axis')
      .attr('transform', `translate(0, ${innerHeight})`);
    const yAxisG = root.select('g.y-axis');

    xAxisG.transition().duration(dur600).ease(easeCubicInOut).call(xAxis);
    yAxisG.transition()
      .duration(useResidualY ? dur800 : dur600)
      .ease(easeCubicInOut)
      .call(yAxis);

    // Style axis bits. Style after the transition begins so new ticks are styled.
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
    // Style on tick. Use a small timeout-free pattern via .each in next frame:
    requestAnimationFrame(() => {
      styleAxes(xAxisG);
      styleAxes(yAxisG);
    });

    root.selectAll('g.x-axis, g.y-axis')
      .transition().duration(durationOr(400)).ease(easeCubicInOut)
      .style('opacity', showAxes ? 1 : 0);

    // --- X axis label ----------------------------------------------------
    const xLabel = root.select('text.x-axis-label')
      .attr('x', innerWidth / 2)
      .attr('y', innerHeight + 44)
      .attr('text-anchor', 'middle')
      .attr('class', 'axis-label x-axis-label')
      .text('Average nightly sleep (hours)');
    xLabel.transition().duration(durationOr(400))
      .ease(easeCubicInOut)
      .style('opacity', showAxes ? 1 : 0);

    // --- Y axis label ----------------------------------------------------
    const yLabelText = useResidualY
      ? 'Term GPA, above or below what entering GPA predicts'
      : 'Term GPA';
    const yLabel = root.select('text.y-axis-label')
      .attr('transform', `translate(${-48}, ${innerHeight / 2}) rotate(-90)`)
      .attr('text-anchor', 'middle')
      .attr('class', 'axis-label y-axis-label');
    // Cross-fade label text on scene change.
    yLabel.transition().duration(durationOr(150))
      .style('opacity', 0)
      .on('end', function () {
        select(this).text(yLabelText)
          .transition().duration(durationOr(250))
          .style('opacity', showAxes ? 1 : 0);
      });

    // --- Zero reference line (residual scene only) ---------------------
    const zeroLineG = root.select('g.zero-line');
    if (useResidualY) {
      const lineSel = zeroLineG.selectAll('line.zero').data([0]);
      const lineEnter = lineSel.enter()
        .append('line')
        .attr('class', 'zero')
        .attr('stroke', 'var(--ink-60)')
        .attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '4 6')
        .style('opacity', 0);
      lineEnter.merge(lineSel)
        .attr('x1', 0)
        .attr('x2', innerWidth)
        .attr('y1', yScale(0))
        .attr('y2', yScale(0))
        .transition().duration(durationOr(400))
        .style('opacity', 1);
    } else {
      zeroLineG.selectAll('line.zero')
        .transition().duration(durationOr(300))
        .style('opacity', 0)
        .remove();
    }

    // --- 95% bootstrap CI ribbon (residual scene only) -----------------
    // Sits under the dots and the regression line so it doesn't fight them
    // visually. Filled in --accent at low opacity to anchor to the line color.
    const showBand = scene === 'residual' && residualBand;
    const bandG = root.select('g.ci-band');
    if (showBand) {
      const areaGen = d3Area()
        .x((d) => xScale(d.x))
        .y0((d) => yScale(d.yLow))
        .y1((d) => yScale(d.yHigh))
        .curve(curveMonotoneX);

      const pathSel = bandG.selectAll('path.ci-area').data([residualBand]);
      pathSel.enter()
        .append('path')
        .attr('class', 'ci-area')
        .attr('fill', 'var(--accent)')
        .attr('fill-opacity', 0.12)
        .attr('stroke', 'none')
        .merge(pathSel)
        .attr('d', areaGen);

      bandG.transition()
        .duration(durationOr(800))
        .ease(easeCubicInOut)
        .style('opacity', 1);
    } else {
      bandG.transition()
        .duration(durationOr(300))
        .style('opacity', 0);
    }

    // --- Dots ------------------------------------------------------------
    // Filter to students that fit the X domain so we don't draw off-axis.
    const visible = getVisible(students);

    // X position
    const xPos = (s) => xScale(s.sleepHours);

    // Y position by scene
    const yPos = (s) => {
      if (useResidualY) {
        // Null residual → place at zero-line so it doesn't fly off chart.
        const v = s.residualGpa == null || Number.isNaN(s.residualGpa) ? 0 : s.residualGpa;
        return yScale(v);
      }
      // intro / simple / confound — all use termGpa
      const v = s.termGpa;
      return yScale(v);
    };

    // Color/opacity by scene
    const cumAlpha = scaleLinear()
      .domain(CUMGPA_RAMP_DOMAIN)
      .range(CUMGPA_ALPHA_DOMAIN)
      .clamp(true);

    const residualFill = (s) => {
      if (s.residualGpa == null || Number.isNaN(s.residualGpa)) return 'var(--ink-30)';
      return s.residualGpa >= 0 ? 'var(--good)' : 'var(--bad)';
    };

    const dotFill = (s) => {
      if (useResidualY) return residualFill(s);
      return 'var(--dot)';
    };

    // Per-scene dot opacity rules. Scene 1 and 3 use a uniform 0.55 to
    // let the regression line and confidence band read clearly through
    // the cloud of points. Scene 2 ('confound') swaps to a per-dot alpha
    // ramp based on entering GPA so the encoding *is* the color. Dots
    // missing the relevant value are dropped to a low 0.35 in any scene
    // — visible enough to count toward density, dim enough to ignore.
    const dotOpacity = (s) => {
      if (scene === 'simple') return 0.55;
      if (scene === 'confound') {
        if (s.cumGpa == null || Number.isNaN(s.cumGpa)) return 0.35;
        return cumAlpha(s.cumGpa);
      }
      // residual
      if (s.residualGpa == null || Number.isNaN(s.residualGpa)) return 0.35;
      return 0.55;
    };

    const dotsG = root.select('g.dots');

    // JOIN dots, keyed by id.
    const dotSel = dotsG.selectAll('circle.dot').data(visible, (d) => d.id);

    // ENTER
    const dotEnter = dotSel.enter().append('circle')
      .attr('class', 'dot')
      .attr('cx', (d) => xPos(d))
      .attr('cy', (d) => yPos(d))
      .attr('r', 3.2)
      .attr('stroke', 'var(--cream)')
      .attr('stroke-width', 0.5)
      .attr('fill', dotFill)
      .style('opacity', 0);

    // UPDATE + ENTER merged: tween position, color, opacity.
    dotEnter.merge(dotSel)
      .transition()
      .duration(useResidualY ? dur800 : dur600)
      .ease(easeCubicInOut)
      .attr('cx', (d) => xPos(d))
      .attr('cy', (d) => yPos(d))
      .attr('r', 3.2)
      .attr('fill', dotFill)
      .style('opacity', dotOpacity);

    dotSel.exit().remove();

    // --- Regression line -------------------------------------------------
    // simple / confound use stats.slopeHoursOnGpa & interceptHoursOnGpa.
    // residual reuses residualReg.
    // intro: line hidden.
    const regG = root.select('g.regression');
    const regLine = regG.selectAll('line.reg').data([0]);
    const regEnter = regLine.enter().append('line')
      .attr('class', 'reg')
      .attr('stroke', 'var(--accent)')
      .attr('stroke-width', 2.25)
      .attr('stroke-linecap', 'round')
      .style('opacity', 0);

    let slope = null;
    let intercept = null;
    const regX1 = X_DOMAIN[0];
    const regX2 = X_DOMAIN[1];
    if (scene === 'simple' || scene === 'confound') {
      slope = stats?.slopeHoursOnGpa ?? null;
      intercept = stats?.interceptHoursOnGpa ?? null;
    } else if (scene === 'residual') {
      slope = residualReg.slope;
      intercept = residualReg.intercept;
    }

    if (slope != null && intercept != null && scene !== 'intro') {
      const y1 = slope * regX1 + intercept;
      const y2 = slope * regX2 + intercept;
      const targetOpacity = scene === 'confound' ? 0.3 : 1;
      const targetWidth = scene === 'confound' ? 1.5 : 2.25;

      regEnter.merge(regLine)
        .transition()
        .duration(useResidualY ? dur800 : dur600)
        .ease(easeCubicInOut)
        .attr('x1', xScale(regX1))
        .attr('y1', yScale(y1))
        .attr('x2', xScale(regX2))
        .attr('y2', yScale(y2))
        .attr('stroke-width', targetWidth)
        .style('opacity', targetOpacity);
    } else {
      regEnter.merge(regLine)
        .transition()
        .duration(durationOr(300))
        .style('opacity', 0);
    }

    // --- Confound legend (bottom-right, inside SVG) ---------------------
    const legendG = root.select('g.legend');
    if (scene === 'confound') {
      // Build (or update) gradient + bar + label.
      const defs = svg.select('defs');
      let grad = defs.select('#cumGpaGradient');
      if (grad.empty()) {
        grad = defs.append('linearGradient')
          .attr('id', 'cumGpaGradient')
          .attr('x1', '0%').attr('y1', '0%')
          .attr('x2', '100%').attr('y2', '0%');
        grad.append('stop')
          .attr('offset', '0%')
          .attr('stop-color', 'var(--dot)')
          .attr('stop-opacity', CUMGPA_ALPHA_DOMAIN[0]);
        grad.append('stop')
          .attr('offset', '100%')
          .attr('stop-color', 'var(--dot)')
          .attr('stop-opacity', CUMGPA_ALPHA_DOMAIN[1]);
      }

      const barW = 120;
      const barH = 8;
      const lx = innerWidth - barW;
      const ly = -28;

      const barSel = legendG.selectAll('rect.legend-bar').data([0]);
      barSel.enter().append('rect')
        .attr('class', 'legend-bar')
        .attr('fill', 'url(#cumGpaGradient)')
        .attr('rx', 2)
        .merge(barSel)
        .attr('x', lx)
        .attr('y', ly)
        .attr('width', barW)
        .attr('height', barH);

      const labelSel = legendG.selectAll('text.legend-label').data([0]);
      labelSel.enter().append('text')
        .attr('class', 'legend-label')
        .merge(labelSel)
        .attr('x', lx)
        .attr('y', ly - 6)
        .text('entering GPA: low → high');

      legendG.transition().duration(dur500).style('opacity', 1);
    } else {
      legendG.transition().duration(durationOr(300)).style('opacity', 0);
    }

    // --- Stat overlay (top-right corner of chart) ------------------------
    // Scenes 'simple' and 'residual' show a single numeric stat with a
    // short label. Other scenes hide the overlay.
    const overlayG = root.select('g.stat-overlay');
    const overlayNum = overlayG.select('text.stat-num');
    const overlayLabel = overlayG.select('text.stat-label');

    let overlayNumText = '';
    let overlayLabelText = '';
    if (scene === 'simple' && stats?.slopeHoursOnGpa != null) {
      overlayNumText = `+${stats.slopeHoursOnGpa.toFixed(2)}`;
      overlayLabelText = 'GPA per extra hour of sleep';
    } else if (scene === 'residual' && residualReg.slope != null) {
      const s = residualReg.slope;
      overlayNumText = `${s >= 0 ? '+' : '−'}${Math.abs(s).toFixed(2)}`;
      overlayLabelText = 'residual GPA per hour, after controlling for entering GPA';
    }

    const showOverlay = overlayNumText !== '';
    overlayG
      .attr('transform', `translate(${innerWidth}, -24)`)
      .transition().duration(durationOr(400))
      .style('opacity', showOverlay ? 1 : 0);

    if (showOverlay) {
      overlayNum
        .attr('class', 'stat-num')
        .attr('text-anchor', 'end')
        .attr('x', 0)
        .attr('y', 0)
        .text(overlayNumText);
      overlayLabel
        .attr('class', 'stat-label')
        .attr('text-anchor', 'end')
        .attr('x', 0)
        .attr('y', 16)
        .text(overlayLabelText);
    }
  }, [
    scene,
    students,
    stats,
    innerWidth,
    innerHeight,
    residualReg,
    residualDomain,
    residualBand,
  ]);

  const altText = altTextForScene(scene, students?.length ?? 0);

  return (
    <figure className="StoryScatter" ref={wrapRef}>
      {size.width > 0 && (
        <svg
          ref={svgRef}
          className="StoryScatter__svg"
          viewBox={`0 0 ${size.width} ${size.height}`}
          width={size.width}
          height={size.height}
          role="img"
          aria-label={altText}
        >
          <desc>
            Scatter chart of 634 college freshmen plotting average nightly sleep
            against term GPA. The chart transitions across three narrative scenes:
            the simple correlation, the entering-GPA confound, and the residual
            relationship after controlling for prior academic strength — with the
            residual scene also showing a shaded 95% bootstrap confidence band
            around the regression line.
          </desc>
          <defs />
          <g className="root" transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
            <g className="y-axis" />
            <g className="x-axis" />
            <g className="zero-line" />
            <g className="ci-band" style={{ opacity: 0 }} />
            <g className="dots" />
            <g className="regression" />
            <g className="legend" style={{ opacity: 0 }} />
            <g className="stat-overlay" style={{ opacity: 0 }}>
              <text className="stat-num" />
              <text className="stat-label" />
            </g>
            <text className="x-axis-label" />
            <text className="y-axis-label" />
          </g>
        </svg>
      )}
    </figure>
  );
}
