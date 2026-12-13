# Watch survey: local app

Survey (Design C) + local Supabase + APIs + dark analytics dashboard with an AI summary.
Runs **on this computer only**. The dashboard has **no login**: it returns 404 in any production build, and in dev
it answers only requests to `localhost` / `127.0.0.1` (the dev server listens on 127.0.0.1, so phones and laptops on the
same Wi-Fi can't reach it; cross-site POSTs are refused).

Built from `../LOCAL-BUILD-PLAN.md`. Full build evidence: `BUILD-REPORT.md`.

## Daily commands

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

## First-time setup

1. Docker Desktop running ("Engine running").
2. `npm install`
3. `npm run db:start`, then `npx supabase status` and copy the API URL and **Secret key** into `.env.local`
   (start from `.env.example`; generate `IP_HASH_SALT` with the command in that file).
4. `npm run dev`

## All scripts

| Script | Does |
|---|---|
| `npm run dev` | Next.js dev server on 127.0.0.1:3000 (runs `sync:survey` first) |
| `npm run db:start` / `db:stop` | Start / stop local Supabase (data kept) |
| `npm run db:reset` | Re-apply all migrations to an empty local DB (**deletes all data**) |
| `npm run sync:survey` | Copy Design C, `survey-data.js` and the brand images from `../survey-designs` into `public/` and wire the endpoints |
| `node scripts/build-brand.mjs` | Rebuild the brand images from the original logos in `../survey-designs/brand/source/`. Run it only when a logo changes, then run `npm run sync:survey` |
| `npm run seed` / `unseed` | Insert ~300 demo responses + ~120 abandoned sessions / delete every `is_demo` row |
| `npm test` | Vitest: unit + API integration (needs the local DB running) |
| `npm run typecheck` / `lint` / `build` | Quality gates |

## Turning on the AI summary (optional)

Either run `ant auth login` in your own terminal and set `ANTHROPIC_USE_CLI_LOGIN=1` in `.env.local`,
or set `ANTHROPIC_API_KEY=...` there. Restart `npm run dev`.
`AI_SUMMARY_MOCK=1` shows a mock summary built from the real numbers (no API call).
If Claude Code warns that its own `/login` is expiring or has ended, run `/login` there first; otherwise Claude Code can
switch to the `ant auth login` sign-in, which bills that Console organisation.

## Where things live

- `public/survey.html`, `public/shared/survey-data.js`: **generated** by `npm run sync:survey`, and **committed**. Edit the masters in `../survey-designs/` instead, then run `npm run sync:survey` and commit the result. The masters sit outside this repository, so a fresh clone or Vercel builds from the committed copies.
- `public/brand/`: **generated and committed** copies of the Mile & Dial and VyaptIX logos. The originals are in `../survey-designs/brand/source/`. The dashboard's name, tagline and footer credit are in `components/dashboard/shell/Brand.tsx`.
- `supabase/migrations/`: the schema. The same files can be pushed to a cloud Supabase project later (`supabase link` + `supabase db push --remote`; without `--remote` this CLI version pushes to the local database).
- `proxy.ts` + `lib/local-only.ts` + `lib/loopback.ts`: the dashboard guard (404 in production; localhost-only and no cross-site writes in dev). **Replace with real auth before real users see the form.**
- `DASHBOARD_PREVIEW_OPEN=1`: the partner-preview switch. Only the exact value `1` turns it on. While it is on, the dashboard is open, with no login, to anyone who has the address, and every page shows a "Preview mode" banner. Use it only while the database holds demo and test data. Off or missing means the 404 behaviour above.
- `vercel.json`: runs the server functions in Mumbai (`bom1`).
