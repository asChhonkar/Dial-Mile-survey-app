import { describe, expect, it } from "vitest";
import { signalCheck } from "@/lib/analytics/aggregate";
import { binDays, chooseBinSize, columnLayout, dayLabelIndexes, labelEvery, weekday } from "@/lib/dashboard/chart-geometry";

function days(start: string, count: number): string[] {
  const t0 = Date.parse(`${start}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) => new Date(t0 + i * 86400000).toISOString().slice(0, 10));
}

describe("columnLayout", () => {
  it("caps the back column at 24px and keeps the front column about half of it", () => {
    expect(columnLayout(7, 700)).toEqual({ band: 100, outer: 24, inner: 12 });
  });
  it("leaves a 2px gap between neighbours when the slot is narrow", () => {
    const l = columnLayout(21, 300);
    expect(l.outer).toBeCloseTo(300 / 21 - 2, 9);
    expect(l.inner).toBe(Math.round(l.outer / 2));
  });
  it("never goes below 1px, even at a year across a phone", () => {
    const l = columnLayout(366, 330);
    expect(l.outer).toBe(1);
    expect(l.inner).toBe(1);
  });
  it("returns zeros for no days or no width", () => {
    expect(columnLayout(0, 500)).toEqual({ band: 0, outer: 0, inner: 0 });
    expect(columnLayout(10, 0)).toEqual({ band: 0, outer: 0, inner: 0 });
  });
});

describe("weekday", () => {
  it("reads the calendar date with no time-zone shift", () => {
    expect(weekday("2026-12-14")).toBe(1); // Monday
    expect(weekday("2026-12-13")).toBe(0); // Sunday
    expect(weekday("nope")).toBe(-1);
  });
});

describe("dayLabelIndexes", () => {
  it("labels every day when each has room", () => {
    expect(dayLabelIndexes(days("2026-12-01", 5), 600)).toEqual([0, 1, 2, 3, 4]);
  });
  it("labels Mondays on a 3-week range", () => {
    const d = days("2026-11-23", 21); // 23 Nov 2026 is a Monday
    const idx = dayLabelIndexes(d, 800);
    expect(idx).toEqual([0, 7, 14]);
    expect(idx.every((i) => weekday(d[i]) === 1)).toBe(true);
  });
  it("thins Mondays so labels stay at least minGap apart", () => {
    const d = days("2026-01-05", 366); // a Monday
    const idx = dayLabelIndexes(d, 330, 56);
    expect(idx.length).toBeGreaterThan(1);
    for (let k = 1; k < idx.length; k++) expect(((idx[k] - idx[k - 1]) * 330) / 366).toBeGreaterThanOrEqual(56);
  });
  it("falls back to the first day when a short range has no Monday", () => {
    expect(dayLabelIndexes(days("2026-12-15", 3), 100)).toEqual([0]);
  });
  it("returns nothing for no days", () => {
    expect(dayLabelIndexes([], 500)).toEqual([]);
  });
});

describe("chooseBinSize", () => {
  it("keeps days while each slot is at least 8px", () => {
    expect(chooseBinSize(21, 670)).toBe(1);
    expect(chooseBinSize(30, 284)).toBe(1); // a one-month survey on a phone stays daily
  });
  it("switches to weeks, then four-week blocks, as the range grows", () => {
    expect(chooseBinSize(90, 284)).toBe(7);
    expect(chooseBinSize(366, 284)).toBe(28);
    expect(chooseBinSize(366, 670)).toBe(7);
  });
});

describe("binDays", () => {
  const pts = days("2026-11-25", 14).map((day, i) => ({ day, completed: i + 1, started: 2 * (i + 1) })); // Wed 25 Nov … Tue 8 Dec
  it("size 1 keeps every day", () => {
    const b = binDays(pts, 1);
    expect(b).toHaveLength(14);
    expect(b[3]).toEqual({ start: "2026-11-28", end: "2026-11-28", days: 1, completed: 4, started: 8 });
  });
  it("weeks are Monday-anchored, with partial first and last weeks", () => {
    const b = binDays(pts, 7);
    expect(b.map((x) => [x.start, x.end, x.days])).toEqual([
      ["2026-11-25", "2026-11-29", 5],
      ["2026-11-30", "2026-12-06", 7],
      ["2026-12-07", "2026-12-08", 2],
    ]);
    expect(b.map((x) => x.completed)).toEqual([15, 63, 27]);
  });
  it("never loses or invents a response", () => {
    const year = days("2026-01-01", 347).map((day, i) => ({ day, completed: i % 5, started: (i % 5) + (i % 3) }));
    for (const size of [1, 7, 28] as const) {
      const b = binDays(year, size);
      expect(b.reduce((a, x) => a + x.completed, 0)).toBe(year.reduce((a, x) => a + x.completed, 0));
      expect(b.reduce((a, x) => a + x.started, 0)).toBe(year.reduce((a, x) => a + x.started, 0));
      expect(b.reduce((a, x) => a + x.days, 0)).toBe(347);
      expect(b[b.length - 1].end).toBe(year[346].day);
    }
    expect(binDays(year, 28).every((x) => x.days <= 28)).toBe(true);
  });
  it("returns nothing for no days", () => {
    expect(binDays([], 7)).toEqual([]);
  });
});

describe("labelEvery", () => {
  it("labels every slot that has room, else every k-th", () => {
    expect(labelEvery(5, 500)).toEqual([0, 1, 2, 3, 4]);
    expect(labelEvery(13, 284)).toEqual([0, 3, 6, 9, 12]);
    expect(labelEvery(0, 284)).toEqual([]);
  });
});

describe("signalCheck", () => {
  it("counts completed responses with no progress event", () => {
    const rows = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    const progress = [{ response_id: "a" }, { response_id: "a" }, { response_id: "c" }, { response_id: "abandoned" }];
    expect(signalCheck(rows, progress)).toEqual({ completed: 4, withoutProgress: 2, share: 0.5 });
  });
  it("share is null with no completed responses", () => {
    expect(signalCheck([], [{ response_id: "x" }])).toEqual({ completed: 0, withoutProgress: 0, share: null });
  });
});
