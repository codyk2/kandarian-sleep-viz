# Slide Deck Outline — Final Project
Paste each slide's content into PowerPoint / Keynote / Google Slides. Export the final deck as `Kandarian_FinalProject_Slides.pdf`.

Recommended visual style: cream background (#FAF8F3), ink text (#1F1B16), single coral accent (#C25A4D), IBM Plex Serif for titles, IBM Plex Sans for body. Match the website so the deck and the live URL feel like one project.

---

## Slide 1 — Title

**Headline (Serif, ~64pt):**
How sleep shapes the freshman year

**Subhead (Sans, ~24pt):**
An interactive scrollytelling visualization of 634 college freshmen

**Byline (Sans, ~18pt, bottom-left):**
Cody Kandarian
DSC 4320 — Data Visualization
Spring 2026

*Optional visual:* a screenshot of the landing hero, dimmed to 60% so the text reads on top.

---

## Slide 2 — The question

**Title:** Does more sleep raise GPA?

**Body bullets:**
- 634 first-year students. Three universities. One semester.
- Fitbit actigraphy, ~45 nights per student.
- Source: Creswell et al., PNAS 2023.
- The question this site asks: is the effect real, or just a confound?

*Visual:* the scrollytelling header, screenshot. No annotation needed.

---

## Slide 3 — The data pipeline

**Title:** From CSV to chart

**Visual:** a 5-step pipeline diagram (boxes left-to-right, arrows between):
`CSV (634 rows) → Filter → Unit-convert → Cap → Residualize → Render`

**Body bullets:**
- **Filter** rows missing core measures (n = 634 surviving).
- **Convert** minutes → hours so the x-axis reads naturally.
- **Cap** the bedtime-variability metric at the 95th percentile — keeps a handful of insomniacs from defining their own quartile.
- **Residualize** term GPA against entering GPA via OLS. *(This is what makes Scene 3 possible.)*

---

## Slide 4 — Scene 1: the raw story

**Title:** Each extra hour, ~0.12 GPA

**Visual:** screenshot of Scene 1 — scatter with regression line and the "+0.12" coral callout.

**Body bullet (one line, large):**
> Slope = +0.119 per hour · R² = 4.1% · n = 634

**Subtext (Sans, small, italic):**
The simple, intuitive story. Maybe too simple.

---

## Slide 5 — Scene 2: the catch

**Title:** Strong students also slept more

**Visual:** screenshot of Scene 2 — same scatter, dots recolored by entering GPA.

**Body bullets:**
- A second pattern surfaces: higher entering GPA correlates with longer sleep.
- Confound check: every 1.0 entering-GPA point → +0.21 sleep hours.
- The question Scene 1 can't answer: *is sleep lifting them, or just tagging the prepared?*

---

## Slide 6 — Scene 3: the controlled view

**Title:** Strip out what they came in with. The lift survives.

**Visual:** screenshot of Scene 3 — y-axis is residual GPA, the residual regression line.

**Body bullets:**
- Y-axis = term GPA above/below what entering GPA alone predicts.
- Residual slope: **+0.077 per hour** (R² = 2.9%).
- Matches the original PNAS paper's reported effect (~+0.07).
- The effect is smaller. It's also more honest.

---

## Slide 7 — The free explorer

**Title:** Then the data is yours

**Visual:** screenshot of the dashboard — show the filters bar, the main scatter with the x-axis chips, the student detail card on hover, and a slice of the permutation test panel.

**Body bullets:**
- Filter by cohort, gender, first-gen, chronotype.
- Switch the x-axis: duration / consistency / timing / napping.
- Hover any of 634 dots for a personal record.
- A permutation test asks "is this gap real?" Some pass. Some fail. The viz says so out loud.

---

## Slide 8 — Tools

**Title:** Built with D3

**Two-column layout:**

| Stack | Why |
|---|---|
| **React 19 + Vite** | Modern shell, fast dev loop, ~110 KB gzipped bundle. |
| **D3 v7** | Per-pixel control over scales, transitions, regression. The rubric puts D3 in the "Exceeds" tier — chosen on purpose. |
| **scrollama v3** | The shipping standard for scrollytelling. |
| **papaparse + IBM Plex** | CSV streaming + editorial typography. |

---

## Slide 9 — What's next

**Title:** What I'd build with more time

**Body bullets (honest list):**
- **Phase 3:** consistency, timing, and napping scenes; ridgeline split by GPA bucket; linked brushing between scatter and ridgeline.
- **Phase 4:** mobile responsive layout; keyboard navigation; cross-browser visual regression.
- The full roadmap lives in `PLAN.md`.

*Subtext (Sans, italic, small):*
The shipped build covers Phases 1 and 2 — the argument and the explorer skeleton. The pipeline is built to extend.

---

## Slide 10 — Thanks + links + acknowledgements

**Title:** Thank you

**Body block (Sans, ~20pt, centered):**

- **Live demo:** *(your Vercel URL)*
- **Video:** *(your YouTube URL, or "see Kandarian_FinalProject_Demo.mp4")*
- **Source:** `Kandarian_FinalProject_SourceCode.zip`

**Acknowledgements (small, bottom):**
Sole contributor — Cody Kandarian (data pipeline, design, implementation, write-up, video).
Data: Creswell et al. (2023), *PNAS* 120(8).
Course: Dr. Wilkerson, DSC 4320, Baylor University.

---

## Rendering tips

- **Aspect ratio:** 16:9. Avoid 4:3.
- **Screenshot capture:** browser at 1920×1080. Use Win + Shift + S, crop to the viewport only — no taskbar.
- **Font fallback:** if you don't have IBM Plex installed, use Source Serif Pro + Source Sans Pro, or Georgia + Helvetica. Don't use Times New Roman or Calibri.
- **Color tokens:** background `#FAF8F3`, ink `#1F1B16`, accent `#C25A4D`.
- **Export:** "File → Export → PDF" in PowerPoint, or "File → Download → PDF Document" in Google Slides. Verify in a PDF reader before submitting.
