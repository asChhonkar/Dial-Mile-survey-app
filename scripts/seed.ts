/**
 * npm run seed — replaces all demo data with a fresh synthetic dataset:
 * ~300 completed responses + ~120 abandoned sessions over the last 21 IST days,
 * every row is_demo = true (remove with `npm run unseed`).
 *
 * Env: SEED (PRNG seed, default fixed) for reproducible answers and counts.
 * Timestamps are relative to "now", so dates move with the clock.
 */
import { assertReachable, deleteDemoRows, fail, scriptClient } from "./db";
import { DEFAULT_SEED, generateSeed, istDay } from "./seed-lib";

const BATCH = 500;

async function insertAll(
  db: ReturnType<typeof scriptClient>,
  table: string,
  rows: object[]
): Promise<void> {
  for (let i = 0; i < rows.length; i += BATCH) {
    const { error } = await db.from(table).insert(rows.slice(i, i + BATCH));
    if (error) fail(`Insert into ${table} failed (rows ${i}–${i + BATCH - 1}): ${error.message}`);
  }
}

async function main() {
  const seed = process.env.SEED ? Number(process.env.SEED) : DEFAULT_SEED;
  if (!Number.isFinite(seed)) fail(`SEED must be a number, got "${process.env.SEED}".`);

  const db = scriptClient();
  await assertReachable(db);

  const removed = await deleteDemoRows(db);
  if (removed.responses || removed.progress) {
    console.log(`Cleared previous demo data: ${removed.responses} responses, ${removed.progress} progress events.`);
  }

  const data = generateSeed({ seed });
  await insertAll(db, "responses", data.responses);
  await insertAll(db, "progress_events", data.progress);

  const days = data.responses.map((r) => istDay(Date.parse(r.received_at))).sort();
  const optins = data.responses.filter((r) => r.whatsapp).length;
  const owners = data.responses.filter((r) => r.owned_count && r.owned_count !== "None").length;
  const byDesign = data.responses.reduce<Record<string, number>>((m, r) => {
    m[r.design] = (m[r.design] ?? 0) + 1;
    return m;
  }, {});

  console.log(`Seeded demo data (SEED=${seed}, all rows is_demo = true):`);
  console.log(`  completed responses : ${data.responses.length}  (owners ${owners}, designs ${JSON.stringify(byDesign)})`);
  console.log(`  abandoned sessions  : ${data.abandonedIds.length}  (progress events only, no responses row)`);
  console.log(`  progress events     : ${data.progress.length}`);
  console.log(`  left a WhatsApp no. : ${optins}`);
  console.log(`  date range (IST)    : ${days[0]} → ${days[days.length - 1]}`);
  console.log("Remove with: npm run unseed");
}

main().catch((e) => fail(e instanceof Error ? e.message : String(e)));
