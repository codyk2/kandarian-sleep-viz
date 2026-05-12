# Sleep & GPA Visualization — Design Plan

**Status:** Approved direction, ready to implement.
**Replaces:** 3D solar-system concept (dropped due to occlusion, comparison failures, and encoding overload).
**Project scope:** Final project, Data Visualization course. ~4 weeks.
**Dataset:** `public/cmu-sleep.csv`, 634 freshmen from 2023 CMU / PNAS study.

---

## 1. The argument in one line

More sleep, more consistent sleep, and aligned timing predict higher term GPA, even after controlling for how strong a student was coming in. The visualization should teach that argument scene by scene, then let the reader poke at 634 real students.

---

## 2. Approach

Two-phase interactive:

**Phase A — scrollytelling reveal.** Sticky chart on the left (60% viewport), scrolling narrative on the right (40%). Each scroll step triggers a smooth transition on the chart: scales shift, dots reposition, encodings swap in. The reader never leaves the same 634 dots. They accumulate understanding.

**Phase B — free explorer.** Sticky scroll ends. Full-width dashboard. Main scatter with X-axis toggle (duration, consistency, timing, naps), ridgeline plot splitting sleep duration by GPA bucket, and a hover-triggered detail card for any student. Filters for cohort, gender, first-gen status, and chronotype. Linked brushing: hover a dot on the scatter, ridgeline row highlights.

---

## 3. Narrative arc (eight scenes)

### Act I — The question

**Scene 1. Hook.** Blank chart. Dots fade in as a plain grid. Copy: "634 CMU freshmen wore Fitbits for a term in 2023. Each dot is one of them." Stat in margin: 634 students, 45 nights average per student.

**Scene 2. The simple story.** Axes animate in. X = average hours of sleep per night, Y = term GPA. Dots slide to position. Regression line draws. Copy highlights the PNAS finding: each additional hour of sleep predicts ~0.07 higher term GPA.

**Scene 3. The catch.** Dots re-color by `cum_gpa` (entering GPA). Pattern appears: students who came in with higher GPAs also slept more. Copy raises the honest objection: maybe these students were already stronger and sleep is a symptom, not a cause.

**Scene 4. The controlled view.** Y-axis transforms. New label: "term GPA vs. what entering GPA predicted." Dots rearrange. The sleep effect is smaller but still visible. Copy: "Even accounting for who came in strong, sleep still pulls the class upward." This is the moment the viz earns its trust.

### Act II — The dimensions

**Scene 5. Consistency.** Introduce `bedtime_mssd` (bedtime variability). Each dot grows a soft radial shimmer: tight ring for consistent sleepers, blurred cloud for erratic. Copy: "It is not just how much. It is how regularly." Show that students with high variability scatter wider on the GPA residual axis.

**Scene 6. Timing.** Dots rotate by `midpoint_sleep` (chronotype). X-axis becomes a 24-hour clock wrap. Early birds cluster on one side, night owls on the other. Copy surfaces a gentler effect: chronotype matters less than consistency, but it is not zero.

**Scene 7. Napping.** Dot size grows or shrinks by `daytime_sleep`. Copy asks: do naps help? Reveal answer from the data (the PNAS paper found naps do not fully compensate). Let the viz speak.

### Act III — The explorer

**Scene 8. Free play.** Sticky scroll releases. The page widens into a dashboard. Title shifts to "Explore 634 students." Filters appear in a top bar. Main scatter, ridgeline below, detail card on hover. User can sort by GPA, filter by cohort or demographics, switch the scatter's X-axis, and inspect any individual.

---

## 4. Visual design

### Typography
- **Serif headline:** IBM Plex Serif, 48-72px on desktop, for scene headlines and the hero. Loads from Google Fonts.
- **Sans body:** IBM Plex Sans, 17-18px, 1.55 line-height, for narrative text and UI labels.
- **Mono numerals:** IBM Plex Mono for all data readouts (GPAs, hours, percentages) to keep digits aligned.
- Three weights used total. No other typefaces.

### Color

Editorial cream register, locked:

| Role | Token | Hex |
|---|---|---|
| Background | `--cream` | `#faf7f2` |
| Ink (text, axes) | `--ink` | `#1a1a1a` |
| Muted ink (secondary text, gridlines) | `--ink-60` | `rgba(26,26,26,0.60)` |
| Dot default | `--dot` | `#2e4a7f` (deep slate blue) |
| Accent (regression line, emphasis) | `--accent` | `#c8553d` (muted coral) |
| Positive residual (above-expected GPA) | `--good` | `#4a7c59` (forest) |
| Negative residual (below-expected GPA) | `--bad` | `#a14a3a` (rust) |
| GPA color scale (cum_gpa encoding, scene 3) | — | Monochrome alpha ramp on `--dot`, 0.25 to 1.0. No rainbow. |

Colorblind safety: all encodings pair color with a second channel (size, position, or shape). Tested against deuteranopia and protanopia before ship.

### Layout

- **Desktop (≥1024px):** Sticky viz pane 60% left, scroll content 40% right, 80px gutters. Max content width 1440px, centered.
- **Tablet (768-1024px):** Same 60/40 split, tighter gutters (40px), chart labels shrink one step.
- **Mobile (<768px):** Stacked. Chart pinned to top 55vh, text scrolls below in a single column. Parallel-coordinate-style scenes degrade to the simpler scatter form on mobile. Filters in the explorer become a bottom sheet.

### Motion
- Scene transitions: 600ms cubic-ease on scales and positions, 300ms fade on copy and axis labels.
- No parallax. No decorative motion. Every animation serves a scale change or a reordering.
- Respect `prefers-reduced-motion`: transitions become instant cuts.

---

## 5. Interaction states

| Feature | Loading | Empty | Error | Hover | Focus (keyboard) |
|---|---|---|---|---|---|
| Hero scatter | Skeleton dots materialize from center, 500ms stagger | N/A (data ships with app) | "Couldn't load the data. Reload?" with retry button | Dot grows +2px, stroke darkens, tooltip appears with student ID and core stats | Same as hover, plus visible focus ring. Arrow keys cycle through dots in scan order. |
| Scene transitions | N/A | N/A | Scene advances without data update, warning toast | N/A | Scene dots announced via ARIA live region on enter |
| Filter (explorer) | Dots dim to 0.3 opacity while filter applies | "No students match these filters. Try loosening one." + reset button | "Filter failed to apply, showing all students" | Filter chip shows count on hover | Tab order: filters → X-axis toggle → scatter → ridgeline |
| Detail card | Card skeleton while fetching (instant in practice, data is local) | N/A | Card shows "Student data unavailable" if lookup fails | N/A | Esc closes card, focus returns to originating dot |
| Ridgeline | Dims during filter recompute | "No data in this GPA bucket" shown per row | Row collapses with warning | Row highlights on hover, tooltip shows bucket count | Tab stops per ridgeline row |

Empty-state tone throughout: warm, specific, points to an action. Never "No data found."

---

## 6. Accessibility

- All charts ship with a "View as table" toggle exposing the underlying data as an HTML table for screen readers.
- Scene copy, axis labels, and ARIA landmarks are set per scene. Live region announces scene changes (e.g., "Scene 4 of 8: the controlled view").
- Color contrast: body text 14:1 on cream, secondary text 7:1, dot default 6.2:1. All exceed WCAG AA.
- Keyboard navigation: full flow from hero to explorer without a mouse. Tab order documented in a11y appendix.
- Touch targets: minimum 44x44px for filters, toggles, and detail-card controls.
- `prefers-reduced-motion` honored: all transitions become instant.
- Alt text on every chart state describes what the user would see: "Scatter of 634 students. X-axis is average hours of sleep, 5 to 9. Y-axis is term GPA, 1.5 to 4.0. Positive trend line shown."

---

## 7. Tech stack

### Keep
- React 19 + Vite (already set up)
- `papaparse` for CSV load

### Add
- `d3` v7: scales, axes, transitions, regression math. The whole of D3, not sub-packages, for simplicity.
- `scrollama` v3: scroll-step detection. Lightweight, well-maintained, the scrollytelling standard.
- `clsx` for conditional class names.

### Drop
- `three`, `@react-three/fiber`, `@react-three/drei`: ~400kb of bundle no longer needed.
- `recharts`: D3 direct is a better fit for custom scrollytelling transitions. Removing it also cuts bundle.

Result: smaller bundle, simpler mental model, standard-stack for data journalism.

### Data pipeline

- Parse `cmu-sleep.csv` once at app start.
- Precompute: average sleep per student (already per-row as `TotalSleepTime`, just convert minutes to hours), residual GPA (simple linear regression of `term_gpa` on `cum_gpa`), consistency bucket (quartiles of `bedtime_mssd`), chronotype bucket (quartiles of `midpoint_sleep`).
- Cache derived arrays on the root context. All scenes and the explorer read from the same memoized object.

---

## 8. Implementation phases

### Phase 1 — Data + hero chart (week 1)
- Strip `src/` of three.js code.
- Add D3, scrollama, remove three/recharts.
- Load + parse CSV, build derived data module (`src/data/processSleepData.js`).
- Render Scene 2 (simple scatter) as a static chart. Nail scales, typography, axes, regression line.
- Acceptance: static chart reads correctly, passes contrast and a11y checks.

### Phase 2 — Scrollytelling engine (week 2)
- Integrate scrollama. Build scene controller.
- Implement Scenes 1 through 4 with smooth transitions (dots reposition, scales shift, copy fades).
- The hard scene is 4: residual Y-axis. Get the regression math and the transition right.
- Acceptance: scrolling through scenes 1-4 feels deliberate, nothing jumps.

### Phase 3 — Dimensions + explorer (week 3)
- Scenes 5 (consistency shimmer), 6 (timing rotation), 7 (nap size).
- Scene 8: dashboard layout, filters, X-axis toggle, ridgeline plot, detail card with linked hover.
- Acceptance: user can land in the explorer and find one specific student's profile in under 20 seconds.

### Phase 4 — Polish, responsive, a11y, deploy (week 4)
- Mobile layout: stacked scenes, bottom-sheet filters.
- Full keyboard flow, ARIA live regions, reduced-motion path.
- Copy pass: every sentence earns its spot.
- Deploy to Vercel (or GitHub Pages if the course requires it).
- Write 1000-word design rationale for the course submission.
- Record 2-3 minute video walkthrough.

---

## 9. What already exists (reuse)

- React 19 + Vite scaffold: keep as-is.
- `papaparse` CSV loader: keep.
- `public/cmu-sleep.csv`: source of truth, do not modify.
- `src/App.jsx`, `src/App.css`: gut the three.js code, keep the shell.
- `index.html`: add Plex font links, update meta title and description.

---

## 10. NOT in scope (explicitly deferred)

| Deferred | Why |
|---|---|
| Per-night sleep data / true weekly "sleep fingerprint" glyphs | Dataset has per-student aggregates, not per-night detail. The fingerprint idea needs nightly data we do not have. |
| 3D rendering of any kind | Occlusion and comparison problems outweigh any novelty benefit. |
| User accounts / comparing yourself to the dataset | Course project, not a product. |
| Full parallel coordinates view | Tested in Option C, dropped. 634 lines is illegible and the ridgeline + scatter combo carries the same information more clearly. |
| Live API / server component | Static JSON + client-side D3. Faster, cheaper, deploys anywhere. |
| Multi-language copy | Single-language (English) is fine for the course. |

---

## 11. Open decisions (worth flagging)

None blocking. One taste call you may want to revisit after seeing Scene 4 built:

- **Residual framing language.** "GPA above/below what entering GPA predicted" is accurate but wordy. Options to consider once the scene is on screen: "GPA surprise," "over/underperformance," or the original phrasing. Decide with the viz in front of you, not in the abstract.

---

## 12. Success criteria

- A reader who scrolls once understands: more sleep helps, even after controlling for who came in strong, and consistency matters too.
- A reader who stays in the explorer can filter to first-gen women in cohort lac1 and see their distribution in under a minute.
- The viz passes WCAG AA contrast and keyboard-only navigation checks.
- The repo has a readable README with the design rationale and a live deploy link.
- Total code under 2500 lines of source. If you blow past 4000, you over-engineered it.

---

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 0 | — | — |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | — | — |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 0 | — | — |
| Design Review | `/plan-design-review` | UI/UX gaps | 1 | CLEAR | Initial 3/10 (solar system) → 9/10 (scrollytelling + explorer). 3 direction decisions made, 0 unresolved. |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | — | — |

**VERDICT:** Design plan approved. Eng review recommended before coding begins to validate the D3 + scrollama integration approach and confirm bundle-size targets.
