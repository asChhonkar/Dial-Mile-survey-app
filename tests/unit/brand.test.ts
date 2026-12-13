import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BRAND } from "@/components/dashboard/shell/Brand";
import nextConfig from "@/next.config";
import { SURVEY_PAGES } from "../../scripts/sync-survey.mjs";

const masters = resolve(process.cwd(), "..", "survey-designs");
const pages = SURVEY_PAGES as [string, string][];

/** The two survey designs that are served: Editorial (C) at "/" and Lumen (B) at "/?design=b". */
const DESIGNS = [
  { id: "C", master: "design-c-editorial-signal.html", copy: "survey.html", defaultTheme: "light" },
  { id: "B", master: "design-b-lumen-dial.html", copy: "survey-lumen.html", defaultTheme: "dark" },
] as const;

describe("served survey designs", () => {
  it("the sync script publishes exactly Design C and Design B", () => {
    expect(pages).toEqual(DESIGNS.map((d) => [d.master, d.copy]));
  });

  it('"/?design=b" serves the Lumen page and "/" serves the Editorial page', async () => {
    const rewrites = await nextConfig.rewrites!();
    const before = (rewrites as { beforeFiles: { source: string; destination: string; has?: { type: string; key: string; value?: string }[] }[] }).beforeFiles;
    expect(before).toHaveLength(2);
    expect(before[0]).toMatchObject({ source: "/", destination: "/survey-lumen.html" });
    expect(before[0].has).toEqual([{ type: "query", key: "design", value: "(?:b|B)" }]);
    expect(before[1]).toEqual({ source: "/", destination: "/survey.html" });
  });
});

describe.each(DESIGNS)("brand: Dial&Mile, a product of VyaptIX Technologies (Design $id)", ({ id, master, defaultTheme }) => {
  const html = readFileSync(resolve(masters, master), "utf8");
  const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
  const footer = html.slice(html.lastIndexOf("<footer"), html.lastIndexOf("</footer>"));

  it("names the brand Dial&Mile and never the old name", () => {
    expect(html).toMatch(/<title>Dial&amp;Mile · /);
    expect(html).not.toMatch(/Mile\s*(&amp;|&)\s*Dial/);
    expect(html).not.toMatch(/mile-dial-/);
    expect(html).not.toMatch(/Watch survey/);
    expect(html).toContain('href="brand/dial-mile-icon.png"');
  });

  it("shows the blue logo top-left, one image per theme", () => {
    expect(header).toMatch(/<img class="logo-on-light" src="brand\/dial-mile-wordmark-blue\.png" alt="Dial&amp;Mile"/);
    expect(header).toMatch(/<img class="logo-on-dark" src="brand\/dial-mile-wordmark-blue-on-dark\.png" alt="Dial&amp;Mile"/);
  });

  it("the footer keeps the cream logo with its tagline and the VyaptIX Technologies credit, without the VyaptIX logo", () => {
    expect(footer).toContain('src="brand/dial-mile-lockup-cream.png"');
    expect(footer).toContain('alt="Dial&amp;Mile. New wrist. New miles."');
    expect(footer).toContain("A product of");
    expect(footer).toContain("VyaptIX Technologies");
    expect(html).not.toContain("vyaptix-logo");
    expect(footer.match(/<img/g)).toHaveLength(1);
  });

  it("every brand image it points to exists", () => {
    const srcs = [...html.matchAll(/(?:src|href)="(brand\/[^"]+)"/g)].map((m) => m[1]);
    expect(new Set(srcs).size).toBeGreaterThanOrEqual(4);
    for (const s of srcs) expect(existsSync(resolve(masters, s)), s).toBe(true);
  });

  it("has the light/dark switch: the shared storage key, its own default, and the toggle button", () => {
    const head = html.slice(0, html.indexOf("<style"));
    expect(head).toContain("localStorage.getItem('dm-theme')");
    expect(head).toContain(`var t='${defaultTheme}'`);
    expect(head).toContain("setAttribute('data-theme',t)");
    expect(header).toMatch(/<button type="button" class="theme-toggle" id="themeToggle"/);
    expect(html).toMatch(new RegExp(`html\\[data-theme="${defaultTheme === "light" ? "dark" : "light"}"\\]`));
  });

  it("has the design switch, with this design marked as the current one", () => {
    const nav = header.slice(header.indexOf('<nav class="view-switch"'), header.indexOf("</nav>"));
    const link = (d: string) => nav.match(new RegExp(`<a [^>]*data-design-link="${d}"[^>]*>`))?.[0] ?? "";
    expect(link("C")).toContain('href="design-c-editorial-signal.html"');
    expect(link("B")).toContain('href="design-b-lumen-dial.html"');
    expect(link(id)).toContain('aria-current="page"');
    expect(link(id === "C" ? "B" : "C")).not.toContain("aria-current");
    // On the website the links become "/?design=…" and keep the tracked source.
    expect(html).toContain("p.set('design', a.getAttribute('data-design-link').toLowerCase())");
  });

  it(`still records itself as design ${id}`, () => {
    expect(html).toContain(`WS.createSession('${id}')`);
    expect(html).toContain('<script src="shared/survey-data.js"></script>');
  });
});

describe("dashboard brand", () => {
  it("uses the same name, tagline and parent", () => {
    expect(BRAND).toEqual({ name: "Dial&Mile", tagline: "New wrist. New miles.", parent: "VyaptIX Technologies" });
  });

  it("the images it shows exist, and the old ones are gone", () => {
    for (const f of ["dial-mile-wordmark-blue.png", "dial-mile-wordmark-blue-on-dark.png", "dial-mile-lockup-cream.png", "dial-mile-icon.png"]) {
      expect(existsSync(resolve(masters, "brand", f)), f).toBe(true);
      expect(existsSync(resolve(process.cwd(), "public", "brand", f)), `public/brand/${f}`).toBe(true);
    }
    for (const f of ["mile-dial-wordmark-cream.png", "mile-dial-wordmark-ink.png", "mile-dial-lockup-cream.png", "vyaptix-logo.png"]) {
      expect(existsSync(resolve(process.cwd(), "public", "brand", f)), f).toBe(false);
    }
    expect(existsSync(resolve(process.cwd(), "app", "icon.png"))).toBe(true);
  });

  it("no dashboard source file still names the old brand or the old images", () => {
    for (const rel of ["components/dashboard/shell/Brand.tsx", "lib/dashboard/title.ts", "app/layout.tsx"]) {
      const src = readFileSync(resolve(process.cwd(), rel), "utf8");
      expect(src, rel).not.toMatch(/Mile\s*&\s*Dial|mile-dial-|vyaptix-logo/);
    }
  });
});
