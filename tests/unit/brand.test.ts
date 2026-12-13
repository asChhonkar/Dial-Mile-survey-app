import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BRAND } from "@/components/dashboard/shell/Brand";

const masters = resolve(process.cwd(), "..", "survey-designs");
const html = readFileSync(resolve(masters, "design-c-editorial-signal.html"), "utf8");

describe("brand: Mile & Dial, a product of VyaptIX Technologies", () => {
  it("the survey master names the brand in the title and the masthead", () => {
    expect(html).toMatch(/<title>Mile &amp; Dial · /);
    expect(html).toMatch(/<img src="brand\/mile-dial-wordmark-ink\.png" alt="Mile &amp; Dial"/);
    expect(html).not.toMatch(/Watch survey/);
  });

  it("the survey footer carries the logo with its tagline and the VyaptIX Technologies credit", () => {
    const footer = html.slice(html.indexOf('<footer class="foot">'), html.indexOf("</footer>"));
    expect(footer).toContain('alt="Mile &amp; Dial. New wrist. New miles."');
    expect(footer).toContain("A product of");
    expect(footer).toContain("VyaptIX Technologies");
    expect(footer).toContain("brand/vyaptix-logo.png");
  });

  it("every brand image the survey master points to exists", () => {
    const srcs = [...html.matchAll(/(?:src|href)="(brand\/[^"]+)"/g)].map((m) => m[1]);
    expect(srcs.length).toBeGreaterThanOrEqual(4);
    for (const s of srcs) expect(existsSync(resolve(masters, s)), s).toBe(true);
  });

  it("the dashboard uses the same name, tagline and parent", () => {
    expect(BRAND).toEqual({ name: "Mile & Dial", tagline: "New wrist. New miles.", parent: "VyaptIX Technologies" });
    for (const f of ["mile-dial-wordmark-cream.png", "mile-dial-lockup-cream.png", "vyaptix-logo.png"]) {
      expect(existsSync(resolve(masters, "brand", f)), f).toBe(true);
    }
    expect(existsSync(resolve(process.cwd(), "app", "icon.png"))).toBe(true);
  });
});
