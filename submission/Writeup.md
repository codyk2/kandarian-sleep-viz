# How Sleep Shapes the Freshman Year

**An Interactive Scrollytelling Visualization of the 2023 PNAS Sleep & GPA Study**

Cody Kandarian
DSC 4320 — Data Visualization
Spring 2026

**Live URL:** *(paste Vercel link here after deployment)*
**Video:** *(paste YouTube link or note "submitted as Kandarian_FinalProject_Demo.mp4")*
**Source:** Submitted as `Kandarian_FinalProject_SourceCode.zip`

---

## 1. Problem motivation

College freshmen are told to sleep more. They rarely see the receipts. This project asks a sharper version of that advice: *given a real dataset of 634 first-year students tracked night-by-night for a full semester, does sleeping more actually predict a higher term GPA — and does that finding survive a confound test?*

The question matters because sleep is one of the few academic levers an undergraduate can pull without money, faculty, or a tutor. If the effect is real, the prescription is concrete. If the effect is an artifact — for example, if the apparent benefit is just "students who came in stronger also slept more" — students deserve to know that, too. An honest visualization should be able to tell either story without flinching.

The audience is a curious general reader — a classmate, a parent, a journalist — not a domain expert. The visualization is built to teach the argument scene by scene before it hands the data over for free exploration.

---

## 2. Data collection *(rubric: 10%)*

**Source:** Creswell, J. D., et al. (2023). *Nightly sleep duration predicts grade point average in the first year of college.* Proceedings of the National Academy of Sciences (PNAS), 120(8).

**Dataset:** `public/cmu-sleep.csv` — 634 first-year students across three institutions (Carnegie Mellon University, University of Washington, Notre Dame) and five cohort sub-studies (`lac1`, `lac2`, `nh`, `uw1`, `uw2`). Sleep behavior was captured by Fitbit actigraphy for roughly 45 nights per student across a single academic term. Each row in the CSV is one student-semester. Columns include:

- `TotalSleepTime` — average minutes of sleep per night
- `daytime_sleep` — minutes of napping
- `bedtime_mssd` — mean successive squared difference of bedtimes (a variability metric)
- `midpoint_sleep` — average sleep midpoint, used as a chronotype proxy
- `frac_nights_with_data` — Fitbit adherence
- `cum_gpa` — entering (pre-term) cumulative GPA
- `term_gpa` — the outcome
- `term_units` — course load
- `demo_gender`, `demo_race`, `demo_firstgen` — numeric demographic codes
- `cohort`, `study` — institutional identifiers

The dataset is publicly released alongside the paper. No additional collection was performed. This is a reasonable, fit-for-purpose data source for the question — Fitbit actigraphy is the gold standard for unobtrusive sleep tracking outside a lab.

---

## 3. Data cleaning + transformations *(rubric: 10%)*

The full pipeline lives in `sleep-solar-system/src/data/processSleepData.js`. Every step is documented inline. The five transforms that matter:

**1. Row filtering.** Drop any student missing `subject_id`, `TotalSleepTime`, or `term_gpa`. These are the three columns the visualization cannot function without. All 634 rows survive.

**2. Unit conversion.** Sleep and napping are stored in minutes. Convert to hours (`÷60`) so the x-axis reads naturally ("six hours" not "360 minutes"). This is a presentation choice, not a statistical one — but it materially affects how the regression slope is interpreted (per-hour, not per-minute).

**3. Demographic code decoding.** The raw CSV uses numeric codes (`demo_gender: 0` → Male, `1` → Female; `demo_firstgen: 0` → No, `1` → Yes). Decoded to readable labels so filters and the permutation test show real words.

**4. Capping the variability metric.** `bedtime_mssd` (mean successive squared difference of bedtimes) has an extreme right tail — a handful of students with chronic insomnia produce values 10× the median, which would otherwise dominate the quartile cuts used for the consistency scale. Each value above the 95th percentile is capped at the 95th percentile before quartile bucketing. This is a conservative outlier treatment that preserves the rank order of the affected students while preventing one observation from defining its own quartile.

**5. Residualization of term GPA against entering GPA.** *(The most important transform.)* The site's third scene shows the sleep effect *with entering GPA controlled for* — that is, asking whether sleep predicts performance above or below what each student's prior GPA would have predicted alone. Implemented as ordinary least squares regression of `term_gpa ~ cum_gpa`, then computing the residual for each student. The full pipeline lives in [`linearRegression()` and Step 5 of `processStudentRows()`](sleep-solar-system/src/data/processSleepData.js). The residuals become the y-axis in Scene 3, turning what was a correlation question into something much closer to a controlled comparison.

Auxiliary transforms: quartile bucketing for the consistency scale (using the capped distribution) and the chronotype scale (using raw sleep midpoints); fixed-threshold bucketing of term GPA into four bands (`<2.5`, `2.5-3.0`, `3.0-3.5`, `3.5+`) used by the permutation test panel.

---

## 4. Design process

The project began as a 3D "solar system" metaphor — each student as an orbiting body, with sleep dimensions encoded as orbit radius, rotation, and size. After prototyping, the metaphor was **rejected**: 3D occlusion broke comparison, the encoding overloaded was incoherent, and the rotating animation hijacked attention from the underlying numbers. The full rationale lives in `sleep-solar-system/PLAN.md`. Choosing what *not* to build was the most important design decision in the project.

The replacement architecture is **two-phase**:

**Phase A — guided scrollytelling.** A sticky chart on the left, narrative copy on the right. As the reader scrolls, scenes trigger smooth D3 transitions on the same 634 dots: scales shift, encodings swap, axes re-label. The reader accumulates an argument without losing the underlying population. Three scenes in the shipped version:

- **Scene 1 — *More sleep, higher GPA. On paper.*** Plain scatter of average nightly sleep against term GPA. The OLS regression line slopes up at **+0.119 per hour** (R² = 4.1%). A simple, intuitive story.
- **Scene 2 — *But the strong students slept more, too.*** Dots recolor by entering GPA. A second pattern surfaces: students who came in stronger also slept more. The chart raises the obvious objection to the scene-one finding.
- **Scene 3 — *Strip out what they came in with. The lift survives.*** The y-axis transforms to residual GPA. Slope narrows to **+0.077 per hour** (R² = 2.9%), but it survives — matching the PNAS paper's reported effect of ~+0.07. The visualization earns its trust here.

**Phase B — free explorer.** A dashboard below the story. Filters for cohort, gender, first-gen status, and chronotype. An x-axis switch between sleep duration, consistency, timing, and napping (planned in `PLAN.md`; partial in the shipped build). A student detail card on hover. And a permutation test panel ("Is the difference real?") that lets the reader check whether observed subgroup differences in sleep and GPA hold up against random shuffling. The free explorer is where the argument hands the data over.

---

## 5. Visual encodings *(rubric: 40%)*

Every encoding is paired with a justification.

**Scatter dot position, x-axis.** `sleepHours` mapped to position. Position is the strongest perceptual channel for quantitative comparison (Cleveland & McGill, 1984). The x-axis carries the variable being argued about.

**Scatter dot position, y-axis.** `termGpa` in Scenes 1 and 2, then `residualGpa` in Scene 3, both mapped to position. The y-axis swap *is* the argument of Scene 3 — re-using the same channel for the controlled variable preserves continuity while shifting meaning.

**Scatter dot color.** No fill in Scene 1; `cumGpa` in Scene 2; the sign of `residualGpa` in Scene 3. Scene 2 uses a monochrome alpha ramp rather than a rainbow scale, avoiding the implication of ordinality where none exists. Scene 3 splits into two colors (rust for below-expected, green for above-expected) but pairs that color with position so the encoding remains colorblind-safe.

**Regression line.** OLS slope drawn through the scatter. The trend line communicates the headline finding without forcing the reader to integrate over 634 dots. The slope annotation is set in mono-numeric coral — the single accent color — to anchor the magnitude.

**Permutation-test histogram bars.** Shuffled mean differences encoded as position, with a secondary color split between bulk and tail. The histogram *is* the chance distribution. Coloring the tails red and the bulk blue lets the reader place the observed line by eye instead of doing math.

**Permutation-test observed line.** The observed mean difference, drawn as a dashed vertical. The dashed style signals "this is the real number, not a simulated one" — a typographic distinction from the surrounding histogram bars.

**Hover detail card.** A full record for any single student, surfaced via tooltip on hover. The free explorer needs an "any-single-dot, full-record" affordance. Hover is the lowest-friction trigger; click pins the card for sustained inspection.

**Filter chips and dropdowns.** Subgroup membership exposed through standard form controls. Predictable labels (Cohort, Gender, First-gen, Chronotype) keep cognitive load on the data, not on the UI.

**Color system.** Cream background, ink text, single coral accent for callouts, and a two-color (rust/green) split for the residual sign. No decorative color. No rainbow. The result reads as editorial design rather than dashboard design, which matches the project's intent: to *argue*, not to *report*.

**Typography.** IBM Plex family, three weights total. Serif (Plex Serif) for headlines and scene titles to evoke editorial register. Sans (Plex Sans) for body and UI. Mono (Plex Mono) for every data readout (GPAs, slopes, percentages, sample sizes), so digits align under each other and the reader can compare numbers at a glance.

**Motion.** Scroll-triggered D3 transitions on dot color, position, and axis labels. The site respects `prefers-reduced-motion` — users who opt out of animation see the same scenes as instant cuts. The accessibility flag is checked once at chart render time and disables all transitions through D3.

---

## 6. Findings *(computed from raw data, n = 634)*

| Statistic | Value |
|---|---|
| Raw slope, term GPA ~ sleep hours | **+0.119** per hour (R² = 4.1%) |
| Baseline, term GPA ~ entering GPA | slope **+0.73**, R² = 40.7% |
| Residual slope, after controlling for entering GPA | **+0.077** per hour (R² = 2.9%) |
| Confound check, sleep hours ~ entering GPA | **+0.21** hours per 1.0 GPA point |

The residual slope of +0.077 matches the PNAS paper's reported effect of ~+0.07. Translation: for every extra hour of nightly sleep, students earned about 0.08 grade-points above what their entering GPA alone would have predicted. A small effect — but a real one, and one that survives the most obvious confound.

The permutation test panel adds a second layer of honesty. Out of four pre-set subgroup comparisons (sleep × gender, GPA × gender, sleep × first-gen, GPA × first-gen), several apparent gaps fail the test. The shipped example: the male-vs-female sleep gap of −0.069 hours (≈4 minutes) sits well inside the random-shuffle distribution at p = 0.305. The viz says so out loud: *"At the 0.05 significance level, we fail to reject H₀."* Showing a null result alongside a positive one is what makes the positive one credible.

---

## 7. Tools *(rubric: 10%)*

| Layer | Tool | Why |
|---|---|---|
| Framework | **React 19** + **Vite** | Modern, hot-reload dev loop; lightweight production bundle (~110 KB gzipped). |
| Charts | **D3 v7** | All scales, axes, transitions, and the on-the-fly residual regression are written directly in D3. The assignment rubric places D3 in the **Exceeds Expectations** tier for Tools. The decision was deliberate: D3 gives the per-pixel control that a publication-grade scrollytelling piece needs. Tableau, Power BI, and ggplot would have been faster to bootstrap and impossible to finish. |
| Scroll detection | **scrollama v3** | The shipping standard for scrollytelling — debounced step triggers tied to viewport position, with reduced-motion fallbacks. |
| CSV parsing | **papaparse v5** | Streams the 60-KB CSV with dynamic typing in the browser. |
| Typography | **IBM Plex (Serif / Sans / Mono)** via Google Fonts | Three weights total. |
| Verification | Custom Node scripts | `scripts/verify-data.mjs` and `scripts/verify-findings.mjs` recompute every slope from the raw CSV and assert against the documented values, so the README's findings table cannot drift from the underlying data. |

---

## 8. Limitations and next steps

The shipped build covers Phases 1 and 2 of the design plan: a three-scene story plus a partial free explorer with filters, hover, and the permutation test panel. Phases 3 and 4 remain:

- **Phase 3.** Additional scenes for consistency (`bedtime_mssd`), timing (`midpoint_sleep`), and napping (`daytime_sleep`); ridgeline plot splitting sleep duration by GPA bucket; linked brushing between scatter and ridgeline.
- **Phase 4.** Mobile responsive layout (the sticky scroll currently assumes a desktop viewport); a11y pass (keyboard navigation through scenes, screen reader review beyond the per-scene alt text already shipped); cross-browser visual regression.

Honesty about what's not done is part of the project's editorial register.

---

## 9. Acknowledgements

This project was completed solo. **Cody Kandarian** is the sole contributor — responsible for data pipeline implementation, design decisions (including the rejected 3D solar-system concept), all React and D3 code, the write-up, and the demo video.

Data courtesy of **Creswell, J. D., et al. (2023)**, *Nightly sleep duration predicts grade point average in the first year of college.* Proceedings of the National Academy of Sciences. The dataset and its preprocessing decisions follow the public release accompanying that paper.

Course staff: **Dr. Wilkerson** and the DSC 4320 teaching team, Baylor University.

---

## 10. Links

- **Live demo (Vercel):** *(paste URL after deployment)*
- **Video demo:** *(paste YouTube URL, or refer to `Kandarian_FinalProject_Demo.mp4` in this submission)*
- **Source code:** `Kandarian_FinalProject_SourceCode.zip` (this submission). Run with `npm install && npm run dev`.
- **Repository:** `github.com/codyk2/DataVizFinalProject` *(private — access on request)*
- **Original study:** Creswell et al. (2023), *PNAS* 120(8). [https://doi.org/10.1073/pnas.2209123120](https://doi.org/10.1073/pnas.2209123120) *(verify DOI before submitting)*

---

*End of write-up.*
