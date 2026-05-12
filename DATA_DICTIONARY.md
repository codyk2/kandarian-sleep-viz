# Data dictionary — `public/cmu-sleep.csv`

The dataset is the public release accompanying Creswell, J. D., et al. (2023), *Nightly sleep duration predicts grade point average in the first year of college*, PNAS 120(8). One row per student-semester. 634 first-year students total across five cohort sub-studies at three institutions (Carnegie Mellon University, University of Washington, Notre Dame).

## Identifier columns

| Column | Type | Description |
|---|---|---|
| `subject_id` | string | Anonymized unique student ID. Used as the React key for every dot in the scatter. |
| `study` | integer | Study group identifier from the original release. Together with `cohort` it locates the student within the PNAS dataset. |
| `cohort` | string | Sub-study code. One of `lac1`, `lac2`, `nh`, `uw1`, `uw2`. Decoded to display labels in [`processSleepData.js`](src/data/processSleepData.js) via `COHORT_LABELS`. |

## Sleep behavior (Fitbit actigraphy, ~45 nights per student)

| Column | Type | Unit | Description |
|---|---|---|---|
| `TotalSleepTime` | number | minutes | Average nightly total sleep time. Converted to **hours** during cleaning (`÷60`) and exposed in the app as `sleepHours`. The main x-axis variable. |
| `daytime_sleep` | number | minutes | Average minutes of daytime napping per day. Converted to hours and exposed as `napHours`. Used by the "Naps" x-axis chip in the explorer. |
| `bedtime_mssd` | number | hours² | Mean successive squared difference of bedtimes — a variability metric. Larger values mean less consistent bed times. Cleaned by **winsorization at the 95th percentile** to prevent a handful of chronic-insomnia outliers from dominating the consistency quartiles. Bucketed into a 4-level "consistency" scale (`Very consistent` → `Very erratic`). |
| `midpoint_sleep` | number | hours after midnight | Average sleep midpoint, used as a **chronotype proxy**. Earlier midpoints = early birds; later = night owls. Bucketed into a 4-level chronotype scale (`Early bird` → `Night owl`) via quartile cuts on the raw distribution. |
| `frac_nights_with_data` | number | fraction in [0, 1] | Fitbit adherence — share of nights with valid actigraphy data. Currently informational; not gated on in the visualization. |

## Academic outcomes

| Column | Type | Unit | Description |
|---|---|---|---|
| `cum_gpa` | number | GPA 0.0–4.0 | **Entering (pre-term) cumulative GPA.** Used to color dots in Scene 2 and as the predictor in the residual regression that powers Scene 3. |
| `term_gpa` | number | GPA 0.0–4.0 | **Term GPA.** The outcome variable. The y-axis in Scenes 1 and 2. |
| `term_units` | number | credit hours | Course load for the term. Currently informational; not surfaced in the visualization. |

## Demographics

The raw CSV stores demographic values as numeric codes. They are decoded to readable labels during cleaning (see `decodeGender`, `decodeRace`, `decodeFirstGen` in [`processSleepData.js`](src/data/processSleepData.js)).

| Column | Type | Raw codes | Decoded labels |
|---|---|---|---|
| `demo_gender` | integer | `0`, `1`, other | `Male`, `Female`, `Unknown` |
| `demo_race` | integer | `0`, `1`, other | `Non-underrepresented`, `Underrepresented`, `Unknown` |
| `demo_firstgen` | integer | `0`, `1`, other | `No`, `Yes`, `Unknown` (whether the student is the first in their family to attend college) |

## Derived fields (produced by `processSleepData.js`, not in the CSV)

| Derived field | How it's computed | Where it's used |
|---|---|---|
| `sleepHours` | `TotalSleepTime / 60` | Main x-axis in every scene |
| `napHours` | `daytime_sleep / 60` | Explorer x-axis ("Naps" chip) |
| `residualGpa` | `term_gpa − (slope × cum_gpa + intercept)`, where the OLS regression is fit across all kept rows | y-axis in Scene 3 — the controlled view |
| `consistencyBucket` | Quartile of the **winsorized** `bedtime_mssd` distribution → one of four labels | Explorer x-axis ("Consistency" chip), legend in detail card |
| `chronotypeBucket` | Quartile of raw `midpoint_sleep` distribution → one of four labels | Explorer chronotype filter, detail card |
| `gpaBucket` | Fixed thresholds on `term_gpa`: `<2.5`, `2.5–3.0`, `3.0–3.5`, `3.5+` | Used by the permutation test panel and the ridgeline plot (planned) |

## Notes on cleaning decisions

- Rows missing any of `subject_id`, `TotalSleepTime`, or `term_gpa` are dropped at ingestion. All 634 surviving rows have these three fields.
- `bedtime_mssd` is winsorized at the 95th percentile *before* quartile bucketing. The clipped value is still used; the row is not removed.
- Consistency uses winsorized values; chronotype uses raw values. The asymmetric treatment reflects which metric has problematic tails — `midpoint_sleep` is bounded by the clock and does not need clipping.
- All regressions are sample-covariance OLS, matching d3's `d3.variance` (sample variance, not population). See the `linearRegression()` block in [`processSleepData.js`](src/data/processSleepData.js) for the implementation.

## Citation

Creswell, J. D., Tumminia, M. J., Price, S., Sefidgar, Y., Cohen, S., Ren, Y., Brown, J., Dey, A. K., Dutcher, J. M., Villalba, D., Mankoff, J., Xu, X., Creswell, K., Doryab, A., Mattingly, S., Striegel, A., Hachen, D., Martinez, G., & Lovett, M. C. (2023). **Nightly sleep duration predicts grade point average in the first year of college.** *Proceedings of the National Academy of Sciences*, 120(8), e2209123120. [https://doi.org/10.1073/pnas.2209123120](https://doi.org/10.1073/pnas.2209123120)
