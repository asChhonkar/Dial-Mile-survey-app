import { notFound } from "next/navigation";
import { isCrossSiteWrite, isDashboardPreviewOpen, isLoopbackRequest } from "./loopback";

/**
 * The dashboard has NO login yet (LOCAL-BUILD-PLAN.md §2, §7.6).
 * Second line of defence behind proxy.ts: any dashboard page or API that
 * runs in a production build answers 404, unless the partner-preview switch
 * DASHBOARD_PREVIEW_OPEN=1 is set (DEPLOY-PLAN.md §4.2).
 * Replace with real auth, and remove the switch, before real users.
 */
export function isLocalOnlyAllowed(): boolean {
  return process.env.NODE_ENV !== "production" || isDashboardPreviewOpen();
}

/**
 * For dashboard pages (server components): renders the 404 page in production
 * (unless the preview switch is on). Pages hold no data (they fetch the
 * dashboard APIs below); the Host check for page requests is done by proxy.ts.
 */
export function assertLocalOnly(): void {
  if (!isLocalOnlyAllowed()) notFound();
}

/**
 * For dashboard route handlers.
 * Switch off: 404 in production or when the request is not addressed to this
 * machine, 403 for a cross-site write; otherwise null.
 * Switch on: the localhost check is skipped; a write whose Origin is not this
 * deployment's own host is still refused with 403.
 */
export function localOnlyResponse(request: Request): Response | null {
  if (isDashboardPreviewOpen()) {
    return isCrossSiteWrite(request, { ownHostOnly: true }) ? new Response("Forbidden", { status: 403 }) : null;
  }
  if (!isLocalOnlyAllowed() || !isLoopbackRequest(request)) {
    return new Response("Not found", { status: 404 });
  }
  if (isCrossSiteWrite(request)) return new Response("Forbidden", { status: 403 });
  return null;
}
