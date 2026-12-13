# Build report: local survey app + dashboard

Built on 13 Dec 2026 from `../Docs/LOCAL-BUILD-PLAN.md`. Everything runs on this computer only. Nothing was deployed or pushed, no cloud account was created, and the live Claude API was never called.

**Labels** (the same as in the other project files):
- **Tested:** I ran it here and saw the result.
- **Verified:** checked at the official source.
- **Reported:** from a secondary source.
- **Inference:** my own judgement.

Unless marked otherwise, everything below is **Tested**.

**Result:** every item in the Definition of done (§11) passed (**Tested**). An independent code review then found one serious and two important issues. All three are fixed and re-tested (Phase 6 below).

---

## 1. What was built

### Survey (public)
| Route | What it does |
|---|---|
| `GET /` | Serves Design C: a byte-identical copy of `survey-designs/design-c-editorial-signal.html`, rewritten from `public/survey.html`. The browser URL stays `/?src=…`. |
| `POST /api/response` | Stores a finished survey. Steps in order: body size limit (20 KB), honeypot, zod validation, rate limit, then insert. The insert is first-write-wins on `id`. `is_demo` is always forced to false. |
| `POST /api/progress` | One row per step reached (step beacon), same checks as above, with a 2 KB limit. |
| `GET /api/health` | `{"ok":true,"db":"up"}` when the database answers. |

`npm run sync:survey` copies the masters from `../survey-designs/` into `public/` and wires in the two endpoints. It runs automatically before `npm run dev` and `npm run build`. The masters themselves were not edited.

### Dashboard (local only, no login)
| Page | Shows |
|---|---|
| `/dashboard` (Overview) | KPI tiles, goal tracker, responses per day, step funnel, channel/device/city, AI summary panel |
| `/dashboard/experiments` | Sell-offer arms (n, yes-rate, 95% Wilson interval), the lowest price people would accept, and the buy test by watch × price arm (prices marked as placeholders) |
| `/dashboard/market` | Budget, brands owned and wanted, barriers, what would convince people, preferred channel, interest |
| `/dashboard/responses` | Searchable, sortable, paged table. The drawer shows labelled answers, with the WhatsApp number masked until Reveal. |
| `/dashboard/leads` | People who opted in, plus the "CSV (no phone numbers)" and "Leads CSV (with numbers)" buttons |
| `/dashboard/ai` | History of stored AI summaries |

| Dashboard API | Purpose |
|---|---|
| `GET /api/dashboard/summary` | Everything Overview, Experiments and Market need |
| `GET /api/dashboard/responses` | The table (filters, search, sort, paging) |
| `GET /api/dashboard/responses/[id]` | One response with labels. Masked unless `?reveal=1`. |
| `GET /api/dashboard/export` | CSV. The default file has no phone column; `?pii=1` gives the leads file. Both have a BOM and a formula guard. |
| `GET` / `POST /api/dashboard/ai-summary` | List / generate an AI summary: off, mock, API key, or CLI login |

Every dashboard route takes the shared filters `from`, `to` (IST days), `src`, `design` and `demo` (`include` / `exclude` / `only`). Bad values are ignored.

**The dashboard is protected without a login:**
- In a production build every dashboard page and API answers 404.
- In dev the server listens on 127.0.0.1 only, so it can only be reached from this computer.
- In dev it answers only requests addressed to `localhost` or `127.0.0.1`, and it refuses cross-site POSTs.
- The code is in `proxy.ts`, `lib/local-only.ts` and `lib/loopback.ts`.

### Database (local Supabase, Postgres 17)
- **Tables:**
  - `responses` and `progress_events`: both have `is_demo`;
  - `rate_limits`;
  - `ai_summaries`.
- **Views** (all `security_invoker`): `v_responses`, `v_daily`, `v_funnel`, `v_sell_by_arm`, `v_buy_by_watch`, `v_budget`, `v_brands_wanted`, `v_barriers`, `v_convince`.
- **Function:** `hit_rate_limit`.
- **Access:**
  - Row-level security is on for every table, with no policies.
  - Only `service_role` has grants, and the server uses only that key.
  - **Tested:** the anon (publishable) key gets `permission denied` (HTTP 401) on `responses`, `progress_events`, `ai_summaries` and `v_responses`.
- **Migrations:** `supabase/migrations/20261213100000_init.sql` and `20261213110000_safe_duration.sql` (a Phase 6 fix).

### Seed data
- `npm run seed` inserts 300 completed demo responses plus about 120 abandoned sessions (progress events only), spread over the last 21 days. All values come from the real `survey-data.js` options, and every row has `is_demo = true`.
- `npm run unseed` deletes every `is_demo` row.

### Tests
- `npm test` runs 13 files and 185 tests (unit tests plus API integration tests against the local database). All pass.

---

## 2. How to run it

```
cd survey-app
npm run db:start        # start the local database (Docker Desktop must be running)
npm run dev             # start the app
# Survey:     http://localhost:3000/?src=test
# Dashboard:  http://localhost:3000/dashboard
# DB browser: http://localhost:54323  (Supabase Studio; check the port with `npx supabase status`)
npm run seed / unseed   # add / remove demo data
npm run db:stop         # stop the database (data is kept)
```

**Current state, as left by the build:**
- The database is running with the demo data: 300 demo responses, 2,034 demo progress events, 0 real rows.
- The dev server is stopped.
- The AI summary is off.

**To switch the AI summary on:** in your own terminal, either run `ant auth login` and set `ANTHROPIC_USE_CLI_LOGIN=1`, or set `ANTHROPIC_API_KEY=…`. Both settings go in `survey-app/.env.local`. Then restart `npm run dev`.

If Claude Code warns that its own `/login` is expiring, run `/login` there first. Otherwise Claude Code can switch to the `ant auth login` sign-in, which bills that Console organisation.

---

## 3. Definition of done: every item with its evidence

Screenshots are in `survey-app/screenshots/`.

### Setup
| Item | Evidence | Result |
|---|---|---|
| `db:start`, `dev`, and `http://localhost:3000` shows Design C with no console errors | Served HTML is byte-identical to the master (`diff -q`). Playwright: 0 console errors at 1440 and 390. Re-checked after the Phase 6 change to `next dev -H 127.0.0.1`: `localhost:3000/?src=test` loads with 0 errors. `survey-1440-step1.png` | Pass |
| `npm run typecheck`, `lint`, `test` and `build` all pass | Final run: typecheck exit 0, lint exit 0, 185/185 tests, clean `next build` (no warnings) | Pass |
| `.env.local` isn't committed; no secret in `public/` or client JS | `git ls-files .env.local`: 0. `git log --all -- .env.local`: 0. A grep for `sb_secret`, `service_role`, `ANTHROPIC` and `SUPABASE_SECRET` over `public/` and `.next/static` matches only the on-screen hint "add ANTHROPIC_API_KEY to survey-app/.env.local". The actual secret-key and salt values appear in 0 files. | Pass |

### Survey (browser, then database)
| Item | Evidence | Result |
|---|---|---|
| Owner path, "Not at this price": the slider appears; `sell_answer='low'`, `sell_min_pct` set | 390 px, `?src=ig`. Row `393352c7…`: `sell_answer=low`, `sell_min_pct=70`, `sell_pct=45`, `paid=150000`. `survey-390-sell-low-slider.png` | Pass |
| Owner path, "Yes, I'd sell" | 1440 px, `?src=wa`. Row `bfefdde0…`: `sell_answer=yes`, `sell_min_pct` null, and the slider was not shown. `survey-1440-pricetest.png`, `survey-1440-done.png` | Pass |
| Non-owner: Selling skipped, progress count updates, `sell_*` null | Row `52447015…`. The label changed from "STEP 2 OF 6" to "STEP 2 OF 5", and the section after "Your watches" was "Buying". `sold_before`, `sell_offer`, `sell_answer`, `sell_min_pct`, `trade_in` and `sell_mode` are null (see Deviation 9 for `sell_pct`). | Pass |
| WhatsApp with consent stores `whatsapp`, `consent=true`, `consent_at`; without consent it is blocked by the survey and by the API | Row `393352c7…`: `whatsapp=9000000001`, `consent=t`, `consent_at` set. Browser: "Please tick the consent box, or clear the number." and 0 requests (`survey-390-consent-blocked.png`). curl: 422 `{"consent":["A WhatsApp number needs consent"]}` and 0 rows. Test `public-api › WhatsApp number without consent → 422` | Pass |
| `?src=ig` / `?src=wa` stored; `design='C'`; `buy_test` has 4 objects | The rows above: `src=ig` / `src=wa`, `design=C`, `jsonb_array_length(buy_test)=4` | Pass |
| `progress_events`: one row per step reached, none for Selling on the non-owner path | Owner: you, own, sell, buy, trust, contact (1 each). Non-owner: you, own, buy, trust, contact, with 0 sell rows | Pass |
| Offline: error and Retry, back online, Retry, exactly one row | The browser context was set offline, then Submit showed "We couldn't send your answers… Retry" (`survey-390-offline-retry.png`). Back online, Retry returned HTTP 200, and `count(*)` for that id = 1 | Pass |
| Back keeps answers; 360 px has no horizontal scroll | Selling → Buying → Back: every choice and the 70% slider were kept. At 360×780, `scrollWidth == clientWidth` on every step (`survey-360-buy.png`) | Pass |
| Honeypot curl gives `{"ok":true}` and no row; invalid curl gives 422 with `fields` | curl: honeypot 200 `{"ok":true}` and 0 rows; invalid input 422 with `fields`. Tests `public-api › honeypot filled…` and `› schema invalid → 422 with fields` | Pass |

### Dashboard (browser, with seed data)
| Item | Evidence | Result |
|---|---|---|
| Six pages load with no console errors at 1440 and 390 px; screenshots saved | 12 page loads: 0 errors or warnings, no horizontal overflow. `dash-1440-{overview,experiments,market,responses,leads,ai}.png`, `dash-390-…` (same six), plus the final-code re-check `dash-1440-overview-final.png` | Pass |
| ≥5 numbers on screen match direct SQL | See the table below | Pass |
| Date, Source, Design and Demo filters change the numbers; the URL keeps them; Reset clears them | Completed went 303 (all) → 112 (7 days) → 46 (+src ig) → 32 (+design C) → 2 (+demo exclude). SQL gave the same 112 / 46 / 32 / 2. The URL `?from=2026-12-07&to=2026-12-13&src=ig&design=C&demo=exclude` survived a reload and sidebar navigation. Reset went back to `/dashboard` and 303 | Pass |
| A survey response appears within one refresh cycle (Responses page and KPI) | Submitted in a second tab (`src=qr-meetup`, id `5221ca17…`). The Responses total went 303 → 304 and the new row appeared on top 20 s later, with no reload (the cycle is 30 s) | Pass |
| Drawer shows labelled answers; number masked until Reveal | Question → option text for all sections, plus the buy-test table. `90xxxxxx01` → Reveal → `9000000001`. Esc closes it. `dash-1440-drawer-masked.png`, `dash-1440-drawer-revealed.png` | Pass |
| Both CSVs download and open cleanly; the default has no `whatsapp` column | Default file: BOM, 34 consistent columns, 304 rows, no `whatsapp` / `ip_hash` / `user_agent`. Leads file: BOM, 36 columns, 94 rows, all with a number (SQL: 94). 0 unguarded formula cells. `dash-1440-leads-buttons.png` | Pass |
| Demo banner shows with seed data and disappears after unseed | After unseed: no banner (the count is 0). After reseed: "Includes 300 demo responses · npm run unseed to remove" (`dash-1440-reseeded-banner.png`) | Pass |
| Empty state correct with zero data, then reseed | I deleted my test rows, then ran unseed: 0 rows. All 5 data pages show "No responses match these filters" with 0 console errors (`dash-1440-empty-{overview,experiments,market,responses,leads}.png`). Reseed brought back 300 rows | Pass |
| AI panel: "not configured" by default; with `AI_SUMMARY_MOCK=1` a summary renders, is stored and appears on the AI history page | Default: the button is disabled, with "AI summary is off. Add ANTHROPIC_API_KEY…", and POST returns 409 `ai_not_configured`. Mock: "Mock summary" with a headline, 5 findings and caveats; row `ba1070e9…` stored with `status=mock`, `model=mock`; listed on `/dashboard/ai`. `dash-1440-ai-mock-panel.png`, `dash-1440-ai-history.png`. The mock was switched off afterwards | Pass |
| Production build: `/dashboard` and `/api/dashboard/summary` return 404 | `next build` + `next start`, after the Phase 6 fixes: `/dashboard`, `/dashboard/leads`, `/api/dashboard/summary`, `/api/dashboard/export?pii=1` and GET/POST `/api/dashboard/ai-summary` all return 404, while `/` and `/api/health` return 200 | Pass |

### Numbers on screen vs direct SQL

**During Phase 5** (303 completed = 300 demo + 3 of my browser rows), Overview with demo included:

| On screen | SQL | Match |
|---|---|---|
| Completed 303 | `select count(*) from v_responses` → 303 | yes |
| Started 424 | distinct progress sessions ∪ completed ids → 424 | yes |
| Watch owners 174 (57.4%) | `owned_count is not null and owned_count <> 'None'` → 174 | yes |
| Sell yes 59 of 174 (33.9%) | `sell_answer='yes'` → 59 of 174 answered | yes |
| WhatsApp opt-ins 94 | `consent and whatsapp is not null` → 94 | yes |
| Median time 3 m 12 s | `percentile_cont(0.5)` of `duration_sec` → 192 | yes |
| Instagram 38% | `src='ig'` → 37.6% | yes |
| Lowest-accept histogram n = 81 | `sell_answer='low'` → 81 | yes |

**After the final cleanup** (300 demo rows only), the same queries were re-run against the final code's API. The Overview screen showed 300, 420 and 94 (`dash-1440-overview-final.png`):

```sql
select count(*) from v_responses;                                                        -- 300  (API kpis.completed 300)
select count(*) from (select response_id from progress_events union select id from v_responses) s; -- 420 (API started 420)
select count(*) from v_responses where owned_count is not null and owned_count <> 'None'; -- 176  (API owners 176)
select count(*) filter (where sell_answer='yes'), count(*) filter (where sell_answer is not null) from v_responses; -- 60 | 176 (API 60/176)
select count(*) from v_responses where consent and whatsapp is not null;                 -- 94   (API optins 94)
select percentile_cont(0.5) within group (order by duration_sec) from v_responses;       -- 194.5 (API 194.5)
select round(100.0*count(*) filter (where src='ig')/count(*),1) from v_responses;        -- 36.7 (API ig 110, 36.7%)
select count(*) from v_responses where sell_answer='low';                                 -- 81   (API sellMinPct base 81)
select count(*) from v_responses where day between '2026-12-07' and '2026-12-13';        -- 108  (API with from/to: 108)
select sell_pct, count(*), count(*) filter (where sell_answer='yes') from v_responses
 where sell_answer is not null group by 1 order by 1;                                     -- 35:56:8, 45:58:22, 55:62:30 (API identical)
```

Why owners and started differ from Phase 5:
- **Owners (174 then, 176 now):** after the empty-state test I unseeded and reseeded.
- **Started (424 then, 420 now):** I deleted my own test sessions.

Inference: the seed spreads rows relative to today's date, so a reseed does not reproduce exactly the same rows. Either way, every pair matched at the time it was checked.

---

## 4. Phase 6: independent code review and fixes

A separate reviewer agent read every change made in the build (read-only). It re-ran the gates and compared 13 dashboard numbers with SQL, and all matched. I checked each finding against the code before fixing it.

| # | Finding | Fix | Evidence |
|---|---|---|---|
| 1 | **Serious:** the dev server listened on every network interface, and the guard only checked the build type. Anyone on the same Wi-Fi, or a web page using DNS rebinding, could download the leads CSV. Any site could also make the browser POST to the AI summary route, which would be a paid call once AI is on. | `npm run dev` is now `next dev -H 127.0.0.1`. `proxy.ts` and every dashboard route reject a Host that isn't loopback (404) and cross-site writes (403). See `lib/loopback.ts`. | `netstat`: only `127.0.0.1:3000` is listening. The Wi-Fi/WSL address is refused. A `Host: attacker.example` header gets 404. A POST with `Origin: http://evil.example` gets 403. A same-origin browser POST still reaches the handler. Tests: `tests/unit/review-fixes.test.ts › loopback guard` (6 tests) |
| 2 | **Important:** one forged submission with timestamps far apart overflowed `duration_sec::int`, and every dashboard page then failed until the row was deleted by hand. | The new migration `20261213110000_safe_duration.sql` makes an out-of-range duration NULL. Every value that fitted before is unchanged. | Inside a rolled-back transaction: a poison row gives the view 301 rows, NULL duration for that row, and median still 194.5. Test `review-fixes-api › forged timestamps far apart` (the summary API returns 200) |
| 3 | **Important:** free text POSTed to the public API (for example a name and address typed into `city`) would reach the Claude prompt. | The AI snapshot folds answers that are not survey options into one "Answers that are not survey options" count. It drops buy-test cells for unknown watches. Phone numbers written with spaces or dashes, or glued to letters, are now redacted. | Test `review-fixes › AI snapshot drops answers that are not survey options` (a name and an injection string don't appear in the snapshot JSON) |
| 4 | The goal pace counted days up to today even when the `to` filter was earlier. | The pace window ends at `min(today, to)`. | The API for 1–7 Dec: 7 days, projected 454 (before: 13 days, 245) |
| 5 | The browser accepted URL filters the server ignores (`design=Z`, `from=2026-02-30`). | The browser now uses the same rules as the API. | Browser: `?design=Z&from=2026-02-30` shows no active filter. Test `› client filter parsing` |
| 6 | The AI demo caveat used the whole-database demo count, not the slice. The banner wording didn't change when demo rows were excluded. | New `demoInSlice` field, used by the prompt and the mock. The banner adds "(hidden by the Demo filter)" when Demo = Exclude. | Browser: "Includes 300 demo responses (hidden by the Demo filter)". Tests in `ai.test.ts` |
| 7 | The public API read the whole body before checking its size, and hashed IPs with an empty salt if `IP_HASH_SALT` was missing. | The body is capped before buffering (Content-Length check, then a stream byte cap). A missing salt now throws. | curl with a 30 KB body: 400. A real payload is still stored (200, 32-character hash, row deleted afterwards). Tests `› guard hardening` |
| 8 | DB paging stopped at the first short page, so it would silently drop rows if the API's row cap were ever lowered. | Paging continues until a page comes back empty. | Test `review-fixes-api › fetchAll paging` (2,500 rows with a page cap of 300) |
| 9 | An unexpected AI error passed raw internal text to the browser. | It is now logged on the server, and the browser gets a generic message. | Existing typed-error tests still pass |

After the fixes: typecheck, lint, 185/185 tests and a clean build all pass, the browser re-checks above were done, and the work is committed.

---

## 5. Deviations from the plan, and why

1. **`supabase/config.jsonc` instead of `config.toml`:** Supabase CLI 3.6 writes the JSONC file. Analytics is switched off there, as the plan intended.
2. **Delete grants on `responses` and `progress_events` for `service_role`:** needed by `npm run unseed` and by test cleanup.
3. **`vitest.config.mts` and `@types/node` ^24:** the `.mts` file avoids an ESM warning, and Vitest 5 requires that Node types version.
4. **Phase 3 overlapped Phase 4:** the survey browser test ran while the dashboard agents were building, after the Phase 2 gate had passed. This saved time and changed no results.
5. **Seed data uses designs A and D as well as C**, in synthetic rows only, so the Design filter has something to change. The live survey is Design C only.
6. **The Supabase CLI offered an "experimental stack"**, which I declined in favour of the default.
7. **Baseline survey screenshots:** serving the masters with `http-server` was blocked by the permission classifier, so I compared against the existing reference screenshots instead. The served HTML is byte-identical to the master, so the comparison only confirms layout.
8. **ESLint ignores the generated copies** `public/shared/**` and `public/survey.html`. They are copies of the masters, which must not be edited here.
9. **`sell_pct` is stored for non-owners.** It is the randomised offer arm, assigned when the session starts, and the setup guide's schema requires it (`z.int().min(1)`). It is not an answer. I read the DoD item "`sell_*` null" as meaning the answer fields, which are all null.
10. **The detail route ignores filters:** it is an exact lookup by id.
11. **`dup_ip` is computed over all completed responses**, ignoring the filters, so a duplicate flag doesn't appear or disappear as you filter.
12. **The CSVs add an `is_demo` column**, so demo rows can be spotted in a file.
13. **`lib/survey-def.ts` reads a fixed path**, to stop Turbopack from tracing the whole project into the server bundle. It fixed the only build warning.
14. **`.playwright-mcp/` is in `.gitignore`**, because the browser-test tool writes logs there.
15. **Phase 6 additions not in the plan:**
    - `next dev -H 127.0.0.1`;
    - the loopback / cross-site checks;
    - the `safe_duration` migration;
    - the `demoInSlice` and `unlisted` fields, which are additive.
16. **Review finding 2, fixed in the database view rather than by rejecting submissions:** the reviewer suggested also rejecting timestamps outside a window around server time. I did not do that. Both timestamps come from the phone's clock, and a wrong phone clock would then lose a real response (Inference). The view fix already stops the dashboard from breaking.

---

## 6. Known issues and what was not tested

**Not tested:**
- **The live Claude call.** By rule, there is no key and no live call. Tested instead:
  - request shape, mock and off states, typed API errors, and the busy lock, through unit tests with a fake client;
  - the mock end to end, in the browser.

  The first real run is the founder's.
- **The 500 `{error:"db"}` path on the dashboard routes, with the database actually down.** The public routes' DB-error paths are tested.
- Real phones, Safari and Firefox. The browser tests used Chromium in Playwright at 360, 390 and 1440 px.

**Known issues:**
- **No timeout on the AI request** (Inference, from the code). The SDK default is 10 minutes, and the busy lock covers only one server process.
- **A failed save can lose a paid result.** If saving a successful live summary to the database fails, the result and its token counts are not kept.
- **Demo WhatsApp numbers look like real ones.** They have the format `99999xxxxx`, a valid Indian mobile format that may belong to real people. Never use a leads CSV that includes demo rows for outreach. Run `npm run unseed` first. The CSV's `is_demo` column marks them.
- **`x-forwarded-for` is trusted for the IP.** That is correct on Vercel, which sets it. On any other host a client could fake it to dodge the rate limit or the `dup_ip` flag.
- **Dev-only Next.js indicator.** The small "N" badge overlaps the sidebar footer at the bottom left. It doesn't appear in production.
- **The dashboard still shows unrecognised answers** (flagged internally). Only the AI snapshot folds them. This is fine locally. Validating answers against the option lists in `/api/response` is a good step before going public.
- **Reference screenshots** show "Rs 1.6 lakh" where the master now shows "Rs 1,65,000". Inference: the references predate a master change. The served survey is the current master.

---

## 7. Steps for later

1. **Add login** for the dashboard. Then replace `proxy.ts`, `lib/local-only.ts` and `lib/loopback.ts` with real auth.
2. **Move to cloud Supabase:** `npx supabase link --project-ref <ref>` then `npx supabase db push`. The same migrations apply. Put the cloud URL and secret key in Vercel's environment settings, not in a file.
3. **Deploy to Vercel** following `SURVEY-SETUP-GUIDE.md` Phase 6. Only the survey and public APIs should be reachable until login exists, and the production 404 guard already ensures that.
4. **Replace the placeholder watch prices** and price arms in `survey-designs/shared/survey-data.js` (the master). Then run `npm run sync:survey`.
5. **Remove demo data before launch:** `npm run unseed`. The banner disappears when none is left.
6. Optional hardening before going public:
   - validate single and multi answers against the survey's option lists in `/api/response`;
   - add a timeout to the AI request.
