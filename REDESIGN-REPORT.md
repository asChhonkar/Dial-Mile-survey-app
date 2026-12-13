# Dashboard redesign report: "Chronograph" (Direction A)

Done on 13 Dec 2026 from `../Docs/DASHBOARD-REDESIGN-BRIEF.md`. The founder chose Direction A from the three mock-ups in `../dashboard-redesign-directions.html`. Everything ran locally. Nothing was pushed or deployed.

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
| Responses per day | Two lines | **Day columns** (added later on 13 Dec 2026, see §5). |
| The two histograms, buy test | Unchanged | Unchanged form. The colours follow the new palette order (gold = first series). |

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

## 5. Responses per day: day columns (added 13 Dec 2026)

The founder asked for a different design for this card. A pre-mortem then listed seven ways it could mislead, and all seven were fixed. Unless a line says otherwise, it is **Tested**.

### 5.1 The design

- **Each day is a column pair on one axis that starts at 0.** A faint cyan column with a cyan "hand" line at its top shows started. A narrower gold column in front shows completed.
- **Overlaid, not stacked.** A session counts as started on the day of its first step and as completed on the day it was submitted, so a day can show more completed than started. A stacked bar would need a negative piece.
- **Minute-track axes.** The day axis has a tick per day and a labelled tick each Monday. The count axis has small ticks between the numbers.
- **Only the busiest column** has its number printed above it.

### 5.2 The seven pre-mortem fixes

| # | Risk | Fix | Check |
|---|---|---|---|
| 1 | Today is a partial day and looked like a collapse | The last column is hatched when it contains today (IST). The axis says "today", the legend says "Today so far (still counting)", the tooltip and the table row say so too. The summary now carries `today`. | 1 hatched column at 1440 and 390 px; tooltip "13 Dec · 16 completed · 19 started · Today so far: still counting." |
| 2 | No values on a touch screen | Tap a column to open its tooltip. Tap it again, or anywhere outside the chart, to close it. | Real touch taps in all three engines: opens, closes on second tap, closes on outside tap |
| 3 | Started can be undercounted when progress signals are lost | New "Signal check" line: completed responses with no progress signal, as a count and a share. It turns into a warning at 10% or more. The summary now carries `signalCheck`. | Screen "0 of 300 (0.0%)" = SQL `count(*) filter (where not exists (select 1 from progress_events …))` → 300, 0. Warning state forced with a patched API response (45 of 300, 15.0%) |
| 4 | One day's pair read as a completion rate | The note says to use the Completion tile. A tooltip footer explains any day with more completed than started. | Forced a day with 9 completed, 4 started: footer "More completed than started: some sessions began earlier." |
| 5 | Only Chromium was tested | The same script ran in Firefox and WebKit (Playwright 1.66 builds). | All checks pass in all three. See §5.4 for what WebKit does and doesn't prove |
| 6 | Started vanished behind completed on long ranges | When a day slot would be under 8 px, days are summed into Monday-anchored weeks, then into 4-week blocks. The legend says "Weekly totals" or "4-week totals". The Table view stays daily. | 347 days at 390 px: 13 columns, started 19.8 px and completed 10 px wide. At 1440 px: 50 weekly columns |
| 7 | Uncommitted work on a side branch, docs out of date | Committed, merged into `master`, this section added, `HANDOFF.md` updated. | `git log` |

The 10% warning level in fix 3 is **Inference**: my own cut-off, not a standard.

### 5.3 Checks

| Check | Result |
|---|---|
| Numbers | Chart table sums to 300 completed and 420 started, the same as §2 |
| Chromium, Firefox, WebKit at 1440 and 390 px | No overlapping or clipped axis labels, no horizontal overflow, hover tooltip appears and clears, Table button works by keyboard (21 rows) |
| Console | Chromium and WebKit: none. Firefox: one "microtasks reordered" warning per page load, which also appears on Leads, a page without this chart |
| `npm run typecheck`, `npm run lint` | Pass |
| `npm test` | **217/217** pass (198 before + 19 new in `tests/unit/day-columns.test.ts`, plus 3 new assertions in `analytics.test.ts`) |
| `npm run build` | Pass |

Screenshots: `screenshots/perday-{chromium,firefox,webkit}-{1440,390}{,-hover,-year}.png`, `perday-*-390-tap.png` and `perday-forced-states-1440.png`.

### 5.4 Files, and what was not tested

- **Changed:** `components/dashboard/charts/PerDayCard.tsx` (rewritten, no longer uses Recharts); `lib/dashboard/chart-geometry.ts` (column layout, day labels, bins); `lib/analytics/types.ts` and `aggregate.ts` (`today`, `signalCheck`); `tests/unit/ai.test.ts` (fixture gained the two fields).
- **AI summary:** the two new fields are part of the summary, so they also reach the AI snapshot. Both are aggregates with nothing personal.
- **Not tested:** a real phone, and real Safari. Playwright's WebKit is the engine Safari is built on, running on Windows. **Inference:** a pass there makes a Safari failure unlikely, but it is not the same as testing on an iPhone.
- **Signal check limit:** it compares completed responses with progress events inside the same date filter. A response completed just after midnight on the first day of a filtered range, whose first steps were the evening before, would count as "no signal". With no date filter this can't happen.

## 6. Brand: Mile & Dial (added 13 Dec 2026)

The founder chose the name **Mile & Dial** with the tagline **"New wrist. New miles."**, supplied the logo, and asked for it on the form and the dashboard with a "product of VyaptIX Technologies" credit at the bottom. Unless a line says otherwise, it is **Tested**.

| Where | What changed |
|---|---|
| Survey form (Design C master, synced to `public/survey.html`) | Masthead shows the Mile & Dial wordmark. New navy footer: the full logo with its tagline, the VyaptIX logo and "A product of VyaptIX Technologies". Page title, tab icon, intro kicker and share title name the brand. The old "Designed & built by VyaptIX" line is gone. |
| Dashboard | Sidebar and mobile top bar show the wordmark. Every page ends with the same footer. Page titles name the brand. The tab icon is the logo's ampersand (`app/icon.png`; the default `favicon.ico` is removed). |

- **Logo files.** `scripts/build-brand.mjs` builds five images from the untouched originals in `../survey-designs/brand/source/`. `sync-survey.mjs` copies them to `public/brand/`.
- **One derived variant.** The supplied logo is cream on navy. For the form's light masthead, the same letterforms are shown in the logo's own navy, with the cyan mark kept. The footer and the dashboard use the supplied colours with the navy background made transparent. No new artwork was drawn.
- **Checks.** Form and dashboard at 1440 and 390 px in Chromium, Firefox and WebKit: all 14 logo images load, no horizontal overflow, no failed requests, no console messages apart from the Firefox warning in §5.3. The standalone master still works (Begin → step 1 → pick an option, no network calls). No rows were written to the database. 221/221 tests pass (4 new in `tests/unit/brand.test.ts`), plus typecheck, lint and build.
- **Screenshots:** `screenshots/brand-{form,dash}-chromium-{1440,390}-{top,bottom}.png`.
- **Not done:** the other four survey designs (A, B, D, E) still carry the old neutral look. No trademark or domain check has been run for "Mile & Dial" (see `../Docs/HANDOFF.md` §6).

## 7. Dial&Mile, a second survey design, and light/dark (added 13 Dec 2026)

Sections 1 to 6 describe the app as it was earlier on 13 Dec 2026, when the brand was "Mile & Dial". This section describes what replaced it later the same day.

- **Name.** The product is **Dial&Mile** (the founder's decision, with a new logo). Every title, label and image name in the form and the dashboard uses it. The tagline is unchanged: "New wrist. New miles."
- **Logo.** `scripts/build-brand.mjs` builds four images from the supplied artwork (`../survey-designs/brand/source/dial-mile-original.png`), used exactly as supplied:
  - the wordmark in blue (`#1B4FD6`), shown top-left on light backgrounds;
  - the wordmark in a lighter blue (`#7AB0FF`), shown top-left on dark backgrounds;
  - the cream logo with its tagline, shown in the footer on a navy panel (`#06182C`) in both themes;
  - the tab icon.

  The two blues are Claude's choice; the founder asked only for "blue".
- **Footer.** The VyaptIX logo image is gone. The text "A product of VyaptIX Technologies" stays.
- **Two survey designs.** `/` serves the Editorial design (Design C). `/?design=b` serves the Lumen design (Design B), which is now branded and published as `public/survey-lumen.html`. Each has a switch to the other in its top-right corner. The tracked source (`?src=`) is kept when switching. Each response records its design. **Limit:** switching reloads the page, so answers given so far are lost.
- **Light and dark.** Both survey designs and the dashboard have a toggle in the top-right corner. One choice is shared by all three, saved in the browser as `dm-theme`. With nothing saved, Editorial starts light, and Lumen and the dashboard start dark.
- **Dashboard light theme.** The colour tokens in `app/globals.css` are overridden under `html[data-theme="light"]`; chart colours read the tokens, so charts follow the theme.
- **Checks (Tested, local production build, Chromium):**
  - typecheck, lint, 276 tests and the build pass;
  - `/`, `/?design=c` and an unknown value serve Editorial; `/?design=b` and `/?design=B` serve Lumen;
  - switching design keeps `src`; the theme chosen on one page is the theme on the other two;
  - both designs in both themes at 1440 and 390 px: intro, inner steps, last step and thank-you screen, with no console errors and no sideways scroll;
  - all six dashboard pages in both themes at 1440 and 390 px, with the preview banner, no console errors and no sideways scroll;
  - one real submission through Lumen at 390 px saved a row with `design = 'B'` and no WhatsApp number; the row was then deleted.
- **Not tested:** Firefox, Safari and a real phone for the new themes; the browser's own date picker and share sheet. The screenshots in `screenshots/` are from before this change and show the old name.
