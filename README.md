# How Sleep Shapes the Freshman Year

An interactive scroll story about sleep and grades, using data from a 2023 PNAS study that tracked first-year college students with Fitbits. This site uses the 634 students in the public dataset.

**[Live demo](https://data-viz-final-project-theta.vercel.app)**

## The question

Do students who sleep more earn higher grades, and does that still hold once you account for the GPA they started with?

| Scene | What you see | What it shows |
|---|---|---|
| **1. Raw correlation** | Nightly sleep against term GPA, with a regression line | Each extra hour of sleep goes with a GPA about 0.12 higher |
| **2. The confound** | The same dots, recolored by entering GPA | Students who came in with higher GPAs also slept more |
| **3. The controlled view** | GPA above or below what entering GPA predicts | The slope shrinks to about 0.08 per hour but doesn't disappear |

After the story, you can explore the data yourself: filter by cohort, gender, first-generation status or chronotype, switch the x-axis between sleep duration, consistency, timing and naps, and run a permutation test on the gap between groups.

## Findings

| Statistic (n = 634) | Value |
|---|---|
| Term GPA by sleep hours | **+0.119** per hour (R² = 4.1%) |
| Term GPA by entering GPA | **+0.73** per point (R² = 40.7%) |
| Residual GPA by sleep hours | **+0.077** per hour (R² = 2.9%), 95% bootstrap CI +0.029 to +0.129 |
| Sleep hours by entering GPA | **+0.21** hours per GPA point |

The residual slope is close to the paper's reported effect of about 0.07. This is observational data, so it shows a link, not that sleep causes better grades. Sleep also explains only a small share of the variation.

## Run it

Needs Node 20.19+, or 22.12 and newer.

```bash
npm install
npm run dev
```

To check the numbers against the raw CSV:

```bash
node scripts/verify-stats.mjs      # checks the statistics code, fails if a check fails
node scripts/verify-findings.mjs   # prints the values in the table above
```

These are run by hand. There is no CI.

## How it's built

- React 19 and Vite
- D3 for the charts and scrollama for the scroll steps
- Papa Parse to read the CSV

The regression, bootstrap and permutation test are in [`src/data`](src/data). Charts have alt text and respect `prefers-reduced-motion`. Mobile layout and full keyboard navigation are unfinished.

[PLAN.md](PLAN.md) is the original design plan. It describes more scenes than the three that were built.

## Data

Creswell, J. D., et al. (2023). [Nightly sleep duration predicts grade point average in the first year of college](https://doi.org/10.1073/pnas.2209123120). *Proceedings of the National Academy of Sciences*, 120(8), e2209123120.

The columns and cleaning steps are described in [DATA_DICTIONARY.md](DATA_DICTIONARY.md).

## About

By Cody Kandarian. This was an individual final project for DSC 4320 (Data Visualization) at Baylor University, Spring 2026. It was built with Claude (Anthropic) as a coding assistant.
