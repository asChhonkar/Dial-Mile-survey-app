import { describe, expect, it } from "vitest";
import { parseFilters, parseListParams } from "@/lib/analytics/filters";

const p = (s: string) => new URLSearchParams(s);

describe("parseFilters", () => {
  it("defaults to demo=include and nothing else", () => {
    expect(parseFilters(p(""))).toEqual({ demo: "include" });
  });
  it("keeps valid values", () => {
    expect(parseFilters(p("from=2026-12-01&to=2026-12-13&src=qr-meetup&design=C&demo=exclude"))).toEqual({
      from: "2026-12-01",
      to: "2026-12-13",
      src: "qr-meetup",
      design: "C",
      demo: "exclude",
    });
    expect(parseFilters(p("demo=only")).demo).toBe("only");
  });
  it("drops bad values instead of failing", () => {
    expect(
      parseFilters(p("from=2026-13-01&to=13/12/2026&src=bad%20src!&design=Z&demo=maybe"))
    ).toEqual({ demo: "include" });
    expect(parseFilters(p("from=2026-02-30"))).toEqual({ demo: "include" }); // not a real date
    expect(parseFilters(p(`src=${"a".repeat(41)}`))).toEqual({ demo: "include" });
    expect(parseFilters(p("design=c"))).toEqual({ demo: "include" });
    expect(parseFilters(p("src=';drop table"))).toEqual({ demo: "include" });
  });
  it("keeps good values next to bad ones", () => {
    expect(parseFilters(p("src=wa&design=QQ&from=x"))).toEqual({ src: "wa", demo: "include" });
  });
});

describe("parseListParams", () => {
  it("defaults", () => {
    expect(parseListParams(p(""))).toEqual({ page: 1, pageSize: 25, sort: "received_desc", consentOnly: false });
  });
  it("clamps pageSize to 1..100 and page to >= 1", () => {
    expect(parseListParams(p("pageSize=500")).pageSize).toBe(100);
    expect(parseListParams(p("pageSize=0")).pageSize).toBe(1);
    expect(parseListParams(p("pageSize=abc")).pageSize).toBe(25);
    expect(parseListParams(p("page=0")).page).toBe(1);
    expect(parseListParams(p("page=-3")).page).toBe(1);
    expect(parseListParams(p("page=4")).page).toBe(4);
  });
  it("sort, q, consent", () => {
    expect(parseListParams(p("sort=budget")).sort).toBe("budget");
    expect(parseListParams(p("sort=nope")).sort).toBe("received_desc");
    expect(parseListParams(p("q=%20Noida%20")).q).toBe("Noida");
    expect(parseListParams(p("q=")).q).toBeUndefined();
    expect(parseListParams(p("consent=1")).consentOnly).toBe(true);
    expect(parseListParams(p("consent=yes")).consentOnly).toBe(false);
  });
});
