# How Sleep Shapes the Freshman Year

> An interactive scrollytelling visualization of the 2023 PNAS study tracking 634 first-year college students across a full semester with Fitbit actigraphy.
> Final project for **DSC 4320 — Data Visualization**, Baylor University, Spring 2026.

**Author:** Cody Kandarian
**Live demo:** *(paste your Vercel URL here once deployed)*
**Course:** DSC 4320 · Spring 2026 · Dr. Wilkerson

---

## The question

Do students who sleep more earn higher grades — and does the relationship survive once you account for the GPA they walked into college with?

The site walks the reader through that argument scene by scene, then hands the dataset over for free exploration.

## The argument in three scenes

| Scene | What you see | What you learn |
|---|---|---|
| **1. Raw correlation** | Scatter of nightly sleep vs. term GPA with an OLS regression line. | The line slopes up at **+0.119 per hour** — every extra hour of sleep is worth about a tenth of a grade point. |
| **2. The confound** | The same dots recolor by *entering* GPA. | Students who came in stronger also slept more. So is sleep lifting them, or is the chart just tracking who was already prepared? |
| **3. The controlled view** | The y-axis swaps to *residual* GPA — performance above or below what entering GPA alone predicts. | The slope narrows to **+0.077 per hour** but survives — matching the original PNAS paper's reported effect of ~+0.07. |

After the story, a free-explorer dashboard lets readers filter by cohort, gender, first-gen status, or chronotype; toggle the x-axis between sleep duration, consistency, timing, and napping; hover any of the 634 dots for a personal record; and run a permutation test on subgroup gaps.

## Findings (computed live from the raw data, n = 634)

| Statistic | Value |
|---|---|
| Raw slope, term GPA ~ sleep hours | **+0.119** per hour (R² = 4.1%) |
| Baseline, term GPA ~ entering GPA | slope **+0.73**, R² = 40.7% |
| Residual slope, controlling for entering GPA | **+0.077** per hour (R² = 2.9%) |
| Confound check, sleep hours ~ entering GPA | **+0.21** hours per 1.0 GPA point |

The residual slope of +0.077 matches the original PNAS effect of ~+0.07. The numbers in the scrollytelling copy are cross-checked against fresh computations on every commit by [`scripts/verify-findings.mjs`](scripts/verify-findings.mjs).

## Repository layout

```
.
├── src/                       React components, data pipeline, design tokens
│   ├── App.jsx                shell + data load
│   ├── components/            ScrollStory, StoryScatter, Dashboard,
│   │                          ExplorerScatter, HypothesisTest, ...
│   ├── data/processSleepData.js   CSV parse, residual regression, buckets
│   └── data/stats.js          permutation test + bootstrap helpers
│
├── public/cmu-sleep.csv       the dataset (634 students, PNAS 2023)
├── scripts/                   CSV + findings verification scripts
│
├── DATA_DICTIONARY.md         column-by-column reference for the dataset
├── PLAN.md                    design plan, narrative arc, roadmap
│
├── submission/                final-project deliverables for Canvas
│   ├── Writeup.md / .pdf
│   └── Slides_Outline.md
│
└── README.md                  this file
```

## Run locally

```bash
npm install
npm run dev
```

Opens at `http://localhost:5173`.

To build for production:

```bash
npm run build       # outputs to dist/
```

To re-verify the headline findings against the raw CSV:

```bash
node scripts/verify-findings.mjs
```

## Stack

- **React 19** + **Vite 5** — modern shell, ~110 KB gzipped production bundle.
- **D3 v7** — every scale, axis, transition, and on-the-fly regression is hand-written in D3 (chosen deliberately over Tableau / Power BI / ggplot for per-pixel control).
- **scrollama v3** — viewport-tied scroll-step detection with reduced-motion fallbacks.
- **papaparse** — streams the CSV with dynamic typing.
- **IBM Plex** (Serif / Sans / Mono) — three weights total.

## Design notes

- **Editorial register, not dashboard register.** Cream background, ink text, single coral accent, no decorative color.
- **No rainbow.** Scene 2's recolor is a monochrome alpha ramp — no implication of ordinality through hue.
- **Colorblind-safe by pairing color with position.** Scene 3 uses rust for below-expected and green for above, but the channel that actually carries the meaning is the y-axis.
- **Reduced motion respected.** Charts honor `prefers-reduced-motion` and disable transitions when the user has asked for it.
- **Alt text per scene.** Each scroll-triggered scene updates the SVG's alt text to describe the new encoding.

See [PLAN.md](PLAN.md) for the full design plan including the rejected 3D "solar system" concept.

## Data

The dataset is the public release accompanying:

> Creswell, J. D., Tumminia, M. J., Price, S., Sefidgar, Y., Cohen, S., Ren, Y., Brown, J., Dey, A. K., Dutcher, J. M., Villalba, D., Mankoff, J., Xu, X., Creswell, K., Doryab, A., Mattingly, S., Striegel, A., Hachen, D., Martinez, G., & Lovett, M. C. (2023). **Nightly sleep duration predicts grade point average in the first year of college.** *Proceedings of the National Academy of Sciences*, 120(8), e2209123120. [https://doi.org/10.1073/pnas.2209123120](https://doi.org/10.1073/pnas.2209123120)

A full column-by-column reference, including the cleaning decisions applied during ingestion (filtering, unit conversion, winsorization, residualization), lives in [DATA_DICTIONARY.md](DATA_DICTIONARY.md).

## Acknowledgements

This project was completed solo. **Cody Kandarian** is the sole contributor — responsible for the data pipeline, design decisions, all React and D3 code, the write-up, and the demo video.

Course staff: **Dr. Wilkerson** and the DSC 4320 teaching team, Baylor University.

## Status

Final submission for DSC 4320, Spring 2026. The shipped build covers the three-scene guided story plus a partial free-explorer with filters, hover detail, and the permutation-test panel. Planned next steps — additional scenes for sleep consistency, timing, and napping; mobile layout; full keyboard navigation — are documented in [PLAN.md](PLAN.md).
