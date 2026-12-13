import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { isLocalOnlyAllowed, localOnlyResponse } from "@/lib/local-only";
import { isCrossSiteWrite, isDashboardPreviewOpen } from "@/lib/loopback";
import { checkCommittedCopies, syncSurvey } from "../../scripts/sync-survey.mjs";

// DEPLOY-PLAN.md §4.1 and §4.2: the partner-preview switch and the build without ../survey-designs.

afterEach(() => {
  vi.unstubAllEnvs();
});

const LIVE = "https://dial-mile.example.app";
const OFF_VALUES = ["", "0", "true", "yes", "on", "01", " 1", "1 ", "2"];

describe("DASHBOARD_PREVIEW_OPEN: only the exact value 1 turns it on", () => {
  it("is off when missing", () => {
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", undefined);
    expect(isDashboardPreviewOpen()).toBe(false);
  });

  it.each(OFF_VALUES)("is off for %j", (v) => {
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", v);
    expect(isDashboardPreviewOpen()).toBe(false);
  });

  it("is on for 1", () => {
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", "1");
    expect(isDashboardPreviewOpen()).toBe(true);
  });
});

describe("dashboard APIs (lib/local-only.ts) in a production build", () => {
  it("switch on: a request to the live address is allowed", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", "1");
    expect(isLocalOnlyAllowed()).toBe(true);
    expect(localOnlyResponse(new Request(`${LIVE}/api/dashboard/summary`))).toBeNull();
    expect(localOnlyResponse(new Request(`${LIVE}/api/dashboard/export?pii=1`))).toBeNull();
  });

  it("switch missing: 404, on the live address and on localhost", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", undefined);
    expect(isLocalOnlyAllowed()).toBe(false);
    expect(localOnlyResponse(new Request(`${LIVE}/api/dashboard/summary`))?.status).toBe(404);
    expect(localOnlyResponse(new Request("http://localhost:3000/api/dashboard/summary"))?.status).toBe(404);
  });

  it.each(OFF_VALUES)("switch = %j: 404", (v) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", v);
    expect(isLocalOnlyAllowed()).toBe(false);
    expect(localOnlyResponse(new Request(`${LIVE}/api/dashboard/summary`))?.status).toBe(404);
  });

  it("switch on: a write from this deployment's own pages is allowed, from another site refused", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", "1");
    const post = (headers: Record<string, string>) =>
      new Request(`${LIVE}/api/dashboard/ai-summary`, { method: "POST", headers: { host: "dial-mile.example.app", ...headers } });
    expect(localOnlyResponse(post({ origin: LIVE, "sec-fetch-site": "same-origin" }))).toBeNull();
    expect(localOnlyResponse(post({ origin: "https://evil.example" }))?.status).toBe(403);
    expect(localOnlyResponse(post({ origin: "https://evil.example", "sec-fetch-site": "cross-site" }))?.status).toBe(403);
    expect(localOnlyResponse(post({ "sec-fetch-site": "same-site" }))?.status).toBe(403);
    // A page on someone's own computer is another site too.
    expect(localOnlyResponse(post({ origin: "http://localhost:3000" }))?.status).toBe(403);
    expect(localOnlyResponse(post({ origin: "not a url" }))?.status).toBe(403);
  });

  it("switch off: the own-host rule does not loosen the local rule", () => {
    const url = "http://localhost:3000/api/dashboard/ai-summary";
    const r = new Request(url, { method: "POST", headers: { origin: "http://evil.example", host: "evil.example" } });
    expect(isCrossSiteWrite(r)).toBe(true);
  });
});

describe("proxy.ts", () => {
  const paths = ["/dashboard", "/dashboard/leads", "/api/dashboard/summary", "/api/dashboard/export"];

  it("switch on, production: lets dashboard pages and APIs through on the live address", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", "1");
    for (const p of paths) {
      const res = proxy(new NextRequest(`${LIVE}${p}`));
      expect(res.status, p).toBe(200);
      expect(res.headers.get("x-middleware-next"), p).toBe("1");
    }
  });

  it("switch missing, production: 404 on the live address and on localhost", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", undefined);
    for (const p of paths) {
      expect(proxy(new NextRequest(`${LIVE}${p}`)).status, p).toBe(404);
      expect(proxy(new NextRequest(`http://localhost:3000${p}`)).status, p).toBe(404);
    }
  });

  it.each(OFF_VALUES)("switch = %j, production: 404", (v) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", v);
    for (const p of paths) expect(proxy(new NextRequest(`${LIVE}${p}`)).status, p).toBe(404);
  });

  it("switch missing, dev: still local only (today's behaviour)", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", undefined);
    expect(proxy(new NextRequest("http://localhost:3000/dashboard")).headers.get("x-middleware-next")).toBe("1");
    expect(proxy(new NextRequest("http://192.168.1.8:3000/dashboard")).status).toBe(404);
    expect(
      proxy(new NextRequest("http://localhost:3000/api/dashboard/ai-summary", { method: "POST", headers: { origin: "http://evil.example" } })).status,
    ).toBe(403);
  });

  it("switch on: a cross-site write is still refused", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", "1");
    const post = (origin: string) =>
      proxy(new NextRequest(`${LIVE}/api/dashboard/ai-summary`, { method: "POST", headers: { origin, host: "dial-mile.example.app" } }));
    expect(post("https://evil.example").status).toBe(403);
    expect(post(LIVE).headers.get("x-middleware-next")).toBe("1");
  });
});

describe("sync-survey without ../survey-designs (fresh clone, Vercel)", () => {
  const dirs: string[] = [];
  const makeApp = (opts: { html?: boolean; data?: boolean; logos?: number }) => {
    const app = mkdtempSync(join(tmpdir(), "sync-survey-"));
    dirs.push(app);
    mkdirSync(join(app, "public", "shared"), { recursive: true });
    mkdirSync(join(app, "public", "brand"), { recursive: true });
    if (opts.html) for (const page of ["survey.html", "survey-lumen.html"]) writeFileSync(join(app, "public", page), "<html></html>");
    if (opts.data) writeFileSync(join(app, "public", "shared", "survey-data.js"), "// data");
    for (let i = 0; i < (opts.logos ?? 0); i++) writeFileSync(join(app, "public", "brand", `logo-${i}.png`), "png");
    return app;
  };
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  it("uses the committed copies and leaves them untouched", () => {
    const app = makeApp({ html: true, data: true, logos: 2 });
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    expect(syncSurvey({ app, masters: join(app, "no-such-folder") })).toBe("committed");
    expect(log.mock.calls[0][0]).toMatch(/using the committed copies/);
    log.mockRestore();
    expect(checkCommittedCopies(app)).toBe(2);
  });

  it("fails with a clear message when the committed copies are missing too", () => {
    const app = makeApp({ html: true, data: false, logos: 0 });
    expect(() => syncSurvey({ app, masters: join(app, "no-such-folder") })).toThrow(
      /committed copies are missing: public\/shared\/survey-data\.js, public\/brand\/\*\.png/,
    );
    expect(() => checkCommittedCopies(makeApp({}))).toThrow(/public\/survey\.html, public\/survey-lumen\.html/);
  });
});

describe("dashboard titles say which mode the dashboard is in", () => {
  it("local when the switch is off, preview when it is on", async () => {
    const { dashboardMode, dashboardTitle } = await import("@/lib/dashboard/title");
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", undefined);
    expect(dashboardMode()).toBe("local");
    expect(dashboardTitle()).toBe("Dial&Mile · Survey dashboard (local)");
    expect(dashboardTitle("Leads")).toBe("Leads · Dial&Mile survey dashboard (local)");
    vi.stubEnv("DASHBOARD_PREVIEW_OPEN", "1");
    expect(dashboardMode()).toBe("preview");
    expect(dashboardTitle("Leads")).toBe("Leads · Dial&Mile survey dashboard (preview)");
  });
});
