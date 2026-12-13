/**
 * npm run unseed — deletes every demo row (is_demo = true) from responses and
 * progress_events. Real (non-demo) rows are never touched.
 */
import { assertReachable, deleteDemoRows, fail, scriptClient } from "./db";

async function main() {
  const db = scriptClient();
  await assertReachable(db);
  const removed = await deleteDemoRows(db);
  console.log(
    `Removed demo data: ${removed.responses} responses, ${removed.progress} progress events. Non-demo rows untouched.`
  );
}

main().catch((e) => fail(e instanceof Error ? e.message : String(e)));
