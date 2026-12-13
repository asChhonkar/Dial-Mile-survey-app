import { afterAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { GET as getSummary } from "@/app/api/dashboard/summary/route";
import { fetchAll, type DbResult } from "@/lib/analytics/server";
import { supabaseAdmin } from "@/lib/supabase";
import type { DashboardSummary } from "@/lib/analytics/types";

// Regression tests for Phase 6 review findings that need the real local DB.
// Our row uses src = 'test', is_demo = false and an IST day in 1999 that no
// other test uses; afterAll deletes only that id.

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  connection: async () => {},
}));

const id = randomUUID();

afterAll(async () => {
  await supabaseAdmin().from("responses").delete().eq("id", id);
});

describe("finding 2: forged timestamps far apart", () => {
  it("do not break v_responses or the summary API", async () => {
    const { error } = await supabaseAdmin().from("responses").insert({
      id,
      survey_version: "2026-12-v1",
      design: "C",
      src: "test",
      received_at: "1999-06-15T06:00:00.000Z",
      started_at: "1900-01-01T00:00:00.000Z",
      submitted_at: "2100-01-01T00:00:00.000Z",
      completed: true,
      last_step: "done",
      device: "mobile",
      sell_pct: 35,
      buy_pct: 65,
      brands_wanted: [],
      buy_test: [],
      barriers: [],
      convince: [],
      consent: false,
      user_agent: "vitest",
      ip_hash: "test",
      hp: "",
      is_demo: false,
    });
    expect(error).toBeNull();

    const v = await supabaseAdmin().from("v_responses").select("id, duration_sec").eq("id", id).single();
    expect(v.error).toBeNull();
    expect(v.data?.duration_sec).toBeNull(); // out of int range → unknown

    const res = await getSummary(new Request("http://localhost/api/dashboard/summary?src=test&from=1999-06-15&to=1999-06-15"));
    expect(res.status).toBe(200);
    const s = (await res.json()) as DashboardSummary;
    expect(s.kpis.completed).toBe(1);
  });
});

describe("finding 8: fetchAll paging", () => {
  it("reads every row even when the server caps pages below PAGE", async () => {
    const all = Array.from({ length: 2500 }, (_, i) => i);
    const CAP = 300; // pretend PostgREST max_rows = 300
    const calls: number[] = [];
    const rows = await fetchAll<number>("fake", async (from, to): Promise<DbResult> => {
      calls.push(from);
      return { data: all.slice(from, Math.min(to + 1, from + CAP)), error: null };
    });
    expect(rows).toEqual(all);
    expect(calls[1]).toBe(CAP);
  });
});
