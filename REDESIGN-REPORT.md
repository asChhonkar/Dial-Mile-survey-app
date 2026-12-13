# Dashboard redesign report: "Chronograph" (Direction A)

Done on 13 Dec 2026 from `../DASHBOARD-REDESIGN-BRIEF.md`. The founder chose Direction A from the three mock-ups in `../dashboard-redesign-directions.html`. Everything ran locally. Nothing was pushed or deployed.

**Labels:**
- **Tested:** I ran it here and saw the result.
- **Verified:** checked at the official source.
- **Reported:** from a secondary source.
- **Inference:** my own judgement.

Unless a line says otherwise, it is **Tested**.

## 1. What changed, chart by chart

| Chart | Before | After (Chronograph) |
|---|---|---|
| **Short single-choice distributions** (≤ 6 answers): channel, device, city, interest, box and papers, sold before, bought used before, trade-in, sell mode, preferred channel (10 cards) | Horizontal bars | **Sub-dials.** One dial per answer, with a minute track round the edge. The arc is that answer's share of the card's base (a full turn = 100%). The value sits in the centre, with the label and n under the dial. The grid is set by item count (6 → 3 × 2, 4 → 2 × 2 on phones / 4 across). |
| **Long or pick-several lists:** budget (7, ordered), barriers and convincers (8, multi-select) | Horizontal bars, scaled to the largest bar | **Minute-track list.** A fine tick scale on every row, gold ticks and baseline up to the value, and a "hand" mark at the exact value. A labelled ruler starts at 0 and ends on a round number (0–30%, 0–50%). |
| **Brands owned vs wanted** (12 brands) | Paired bars | **Paired minute tracks:** owned in gold, wanted in cyan, on one shared 0–40% ruler, in two columns at 1440 px. |
| **Funnel by step** | Horizontal bars | **Bezel rings.** Each step is one ring, the outermost being the first step. The ring's sweep is its % of everyone who started (¾ turn = 100%). The owners-only "Selling" ring is dashed cyan, and a note says why its count is lower. Labels show sessions and %. Hovering a ring highlights it and shows a tooltip. |
| **Sell yes-rate by offer arm** | Columns with 95% error bars | **Needle gauges.** All three use the same 0–100% scale. The needle marks the yes-rate and the shaded arc the 95% Wilson interval. Printed under each gauge: the rate, the offer, n, the yes count and the 95% range. The "too few to compare" warning and the placeholder-prices note are kept. |
| **Goal tracker** | Linear progress bar | **270° bezel from 0 to 1,000.** A gold arc for completed and a cyan outer arc for "needed by today", with a cyan tick at its low end. The number sits in the centre and the pace badge below. `role="progressbar"` is kept. |
| **KPI tiles** (completion, watch owners, sell yes-rate) | Number only | A small dial beside the number. Other tiles are unchanged. |
| Responses per day, the two histograms, buy test | Unchanged | Unchanged form. The colours follow the new palette order (gold = first series). |

**Palette:** gold `#b8962e` is now the first series colour and cyan `#14b0cc` the second. The hexes are the ones already in the dashboard, in a new order. I re-ran the dataviz validator on `#b8962e,#14b0cc,#8b7cf6` with `--mode dark --surface #111217 --pairs all` and every check passed (worst colour-blind ΔE 10.9, normal-vision ΔE 18.3). Text still uses the text colours.

**Motion:** gauge needles sweep in from 0 (a transform animation, 0.9 s), and arcs fade in (opacity only). With `prefers-reduced-motion` on, the needle animation took 0.01 ms (measured as `1e-05s`).

### Files

- **New:**
  - `lib/dashboard/chart-geometry.ts`: angles, arcs, ticks and round-number scales, as pure functions;
  - `components/dashboard/charts/dial/Dial.tsx`: minute track and share dial;
  - `dial/SubDialGrid.tsx`;
  - `dial/TrackList.tsx`;
  - `tests/unit/chart-geometry.test.ts`: 13 tests.
- **Changed:**
  - `DistributionCard.tsx`;
  - `FunnelCard.tsx`;
  - `SellArmsCard.tsx`;
  - `GoalTracker.tsx`;
  - `KpiTiles.tsx`;
  - `BrandsCard.tsx`;
  - `chart-theme.ts`;
  - `app/globals.css`: palette order and the `dial-sweep` animation.
- **Removed:** `components/dashboard/charts/BarList.tsx`. Nothing used it any more.
- **Not touched:**
  - `lib/analytics/**` and `lib/ai/**`;
  - `types.ts` (no new fields);
  - API routes and SQL;
  - `proxy.ts`, `lib/local-only.ts` and `lib/loopback.ts`;
  - `survey-designs/` and the survey at `/`.

  I confirmed this with `git status` before committing.

## 2. Checks

| Check | Result |
|---|---|
| 6 pages × 2 widths (1440 and 390 px) in a real browser (Playwright, Chromium) | 12/12 loads: 0 console errors or warnings, no page errors, no horizontal overflow (`scrollWidth == clientWidth`) |
| Hover tooltips | Funnel ring "Selling": 218 sessions, 51.9% of start, "Shown only to watch owners". Sub-dial "ig": 110 of 300 completed, 36.7%. Gauge "45%": 37.9%, 27%–51%, 58 answered, Yes 22 · Not at this price 25 · Never 11 |
| Keyboard | Focused the channel card's Table button and pressed Enter: the table appeared with 6 rows (first row `ig 110 36.7%`) |
| Screen readers | Every chart still has its screen-reader summary and hidden data table (checked on Experiments: 3 summaries, 3 table captions) |
| Empty state (filter 2020-01-01 to 2020-01-02) | The "No responses match these filters" message showed on Overview (6 cards), Experiments (3) and Market, with 0 errors |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass |
| `npm test` | **198/198** pass (the original 185 + 13 new). None disabled. |
| `npm run build` | Pass, with no warnings or errors in the output |

### Numbers on screen vs direct SQL (seed data: 300 demo responses, no filters)

| On screen | SQL (`docker exec supabase_db_survey-app psql`) | Match |
|---|---|---|
| Funnel "About you 420 · 100%" and KPI Started 420 | `select count(*) from (select response_id as id from progress_events union select id from v_responses) s` → 420 | yes |
| KPI Completion 71.4% | 300 completed (`select count(*) from v_responses`) ÷ 420 → 71.4 | yes |
| Funnel "Selling 218 · 52%" | `… progress_events where step='sell' union … v_responses where sell_answer is not null` → 218 | yes |
| Sub-dial "ig 36.7%, n = 110" | `count(*) filter (where src='ig')`, `count(*)` → 110, 300, 36.7 | yes |
| Gauge "37.9%, offer at 45%, n = 58 · 22 yes" (and 35%: 14.3%, n 56; 55%: 48.4%, n 62) | `select sell_pct, count(*), count(*) filter (where sell_answer='yes') … group by 1` → 35: 56/8/14.3 · 45: 58/22/37.9 · 55: 62/30/48.4 | yes |
| Box and papers "Both 64.2%, n = 113", base 176 owners | `group by box_papers` → Both 113 of 176, 64.2 | yes |
| Barriers "Fear of fakes 49%", n = 300 | `count(*) filter (where 'Fear of fakes' = any(barriers))` → 147 of 300, 49.0 | yes |

## 3. Screenshots (`survey-app/screenshots/`)

- **Pages:** `redesign-1440-{overview,experiments,market,responses,leads,ai}.png` and `redesign-390-…` (the same six).
- **Hover states:** `redesign-1440-hover-funnel.png`, `redesign-1440-hover-dial.png`, `redesign-1440-hover-arms.png`.
- **Empty state:** `redesign-1440-empty-market.png`.

Responses, Leads and AI have no chart changes. Their screenshots show that the shell is unchanged.

## 4. Known limits and what was not tested

- **Radial distortion (Inference, noted in the design proposal):** in the funnel rings, outer rings are longer than inner rings at the same %. The card says so in a note, and the sweep angle, printed numbers and Table view stay exact. Sub-dials and gauges are harder to compare closely than bars (for example 10.3% vs 11.0%). The printed values carry the precision.
- **Funnel labels at 390 px** render at about 9–10 px, because they scale with the ring drawing. They are readable, but small. The Table view gives the same numbers at full size.
- **Touch:** hover tooltips don't appear on touch screens. Every value is printed, so nothing is lost. I didn't test on a real phone, only in Chromium at 390 px.
- **Browsers:** tested in Chromium only, not Safari or Firefox. The needle animation uses a CSS transform on an SVG group, which is standard. **Inference:** it should work in both, but I haven't checked.
- **Scale with real data:** I tested with the 300-row seed only. At 1,000+ responses the forms don't change (dials and tracks show shares, not counts).
- **AI summary panel:** not changed. The mock summary on Overview is an old stored row from the build phase.
