import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { wireEndpoints } from "../../scripts/sync-survey.mjs";

const wire = wireEndpoints as (s: string) => string;
const master = readFileSync(resolve(process.cwd(), "..", "survey-designs", "shared", "survey-data.js"), "utf8");

describe("sync-survey wireEndpoints", () => {
  it("sets both endpoints in the real master copy", () => {
    const out = wire(master);
    expect(out).toMatch(/\bendpoint: '\/api\/response'/);
    expect(out).toMatch(/progressEndpoint: '\/api\/progress'/);
    expect(out).not.toMatch(/endpoint:\s*null/i);
  });

  it("does not change anything else in the file", () => {
    const out = wire(master);
    const strip = (s: string) =>
      s.replace("endpoint: '/api/response'", "X").replace("progressEndpoint: '/api/progress'", "Y");
    const stripMaster = (s: string) =>
      s.replace(/progressEndpoint:\s*null/, "Y").replace(/endpoint:\s*null/, "X");
    expect(strip(out)).toBe(stripMaster(master));
  });

  it("leaves the master file on disk untouched", () => {
    const again = readFileSync(resolve(process.cwd(), "..", "survey-designs", "shared", "survey-data.js"), "utf8");
    expect(again).toMatch(/endpoint: null/);
    expect(again).toMatch(/progressEndpoint: null/);
  });

  it("fails loudly when `endpoint: null` is missing", () => {
    const broken = master.replace(/(^|[^A-Za-z])endpoint:\s*null/, "$1endpoint: '/x'");
    expect(() => wire(broken)).toThrow(/endpoint: null/);
  });

  it("fails loudly when `progressEndpoint: null` is missing", () => {
    const broken = master.replace(/progressEndpoint:\s*null/, "progressEndpoint: '/y'");
    expect(() => wire(broken)).toThrow(/progressEndpoint: null/);
  });

  it("fails loudly on an empty file", () => {
    expect(() => wire("")).toThrow();
  });
});
