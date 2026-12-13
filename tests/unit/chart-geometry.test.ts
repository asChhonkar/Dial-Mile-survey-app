import { describe, expect, it } from "vitest";
import { arcPath, clamp01, niceScale, polar, tickAngles } from "@/lib/dashboard/chart-geometry";

const close = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-9);

describe("clamp01", () => {
  it("clamps to 0..1 and maps non-finite to 0", () => {
    expect(clamp01(-0.2)).toBe(0);
    expect(clamp01(0.4)).toBe(0.4);
    expect(clamp01(1.7)).toBe(1);
    expect(clamp01(Number.NaN)).toBe(0);
    expect(clamp01(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("polar (0° = 12 o'clock, clockwise)", () => {
  it("puts 0° straight up and 90° to the right", () => {
    const [x0, y0] = polar(50, 50, 10, 0);
    close(x0, 50);
    close(y0, 40);
    const [x90, y90] = polar(50, 50, 10, 90);
    close(x90, 60);
    close(y90, 50);
    const [x180, y180] = polar(50, 50, 10, 180);
    close(x180, 50);
    close(y180, 60);
    const [xm90, ym90] = polar(50, 50, 10, -90);
    close(xm90, 40);
    close(ym90, 50);
  });
});

describe("arcPath", () => {
  it("returns an empty path for a zero or negative sweep", () => {
    expect(arcPath(0, 0, 10, 30, 30)).toBe("");
    expect(arcPath(0, 0, 10, 30, 10)).toBe("");
  });

  it("uses the small-arc flag up to 180° and the large-arc flag beyond", () => {
    expect(arcPath(50, 50, 10, 0, 90)).toBe("M50,40 A10,10 0 0 1 60,50");
    expect(arcPath(50, 50, 10, 0, 270)).toBe("M50,40 A10,10 0 1 1 40,50");
  });

  it("draws a full turn as two half arcs (a single 360° arc renders nothing)", () => {
    const d = arcPath(50, 50, 10, 0, 360);
    expect(d).toBe("M50,40 A10,10 0 1 1 50,60 A10,10 0 1 1 50,40");
  });

  it("works for sweeps that start at negative angles (gauge from -120° to +120°)", () => {
    expect(arcPath(0, 0, 10, -120, 120)).toMatch(/^M-8\.66,5 A10,10 0 1 1 8\.66,5$/);
  });
});

describe("tickAngles", () => {
  it("returns count + 1 evenly spaced angles including both ends", () => {
    expect(tickAngles(-120, 240, 4)).toEqual([-120, -60, 0, 60, 120]);
  });
  it("can skip the end tick on a closed circle", () => {
    expect(tickAngles(0, 360, 4, { closed: true })).toEqual([0, 90, 180, 270]);
  });
});

describe("niceScale", () => {
  it("rounds a share up to a round top with 2–5 major steps", () => {
    expect(niceScale(0.367, { fraction: true })).toEqual({ max: 0.4, step: 0.1, majors: 4, minorPerMajor: 5 });
    expect(niceScale(0.49, { fraction: true })).toEqual({ max: 0.5, step: 0.1, majors: 5, minorPerMajor: 5 });
    expect(niceScale(0.12, { fraction: true })).toEqual({ max: 0.15, step: 0.05, majors: 3, minorPerMajor: 5 });
    expect(niceScale(0.95, { fraction: true })).toEqual({ max: 1, step: 0.25, majors: 4, minorPerMajor: 5 });
  });

  it("never lets a share scale pass 100%", () => {
    expect(niceScale(1, { fraction: true }).max).toBe(1);
  });

  it("keeps the largest value inside the scale", () => {
    for (const v of [0.01, 0.033, 0.2, 0.2001, 0.61, 0.999]) {
      const s = niceScale(v, { fraction: true });
      expect(s.max).toBeGreaterThanOrEqual(v);
      expect(s.majors).toBeGreaterThanOrEqual(1);
      expect(s.majors).toBeLessThanOrEqual(5);
    }
  });

  it("uses 1-2-5 steps for counts", () => {
    expect(niceScale(232, { fraction: false })).toEqual({ max: 250, step: 50, majors: 5, minorPerMajor: 5 });
    expect(niceScale(7, { fraction: false })).toEqual({ max: 8, step: 2, majors: 4, minorPerMajor: 2 });
  });

  it("falls back to a unit scale for empty data", () => {
    expect(niceScale(0, { fraction: true })).toEqual({ max: 1, step: 0.25, majors: 4, minorPerMajor: 5 });
    expect(niceScale(0, { fraction: false })).toEqual({ max: 1, step: 1, majors: 1, minorPerMajor: 1 });
  });
});
