// Helpers shared by the two scatter charts.
import { extent as d3Extent } from 'd3';

// Reduced motion check. Returns 0 if user prefers reduced motion, else `dur`.
export function durationOr(dur) {
  if (typeof window === 'undefined' || !window.matchMedia) return dur;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : dur;
}

// Compute a symmetric residual Y-domain that pads 10% beyond actual extent.
export function computeResidualDomain(students) {
  const vals = students
    .map((s) => s.residualGpa)
    .filter((v) => v != null && !Number.isNaN(v));
  if (vals.length === 0) return [-1.2, 1.2];
  const [lo, hi] = d3Extent(vals);
  const reach = Math.max(Math.abs(lo), Math.abs(hi)) * 1.1;
  return [-reach, reach];
}
