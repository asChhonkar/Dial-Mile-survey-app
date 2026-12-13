import { notFound } from "next/navigation";
import { isCrossSiteWrite, isLoopbackRequest } from "./loopback";

/**
 * The dashboard has NO login yet (LOCAL-BUILD-PLAN.md §2, §7.6).
 * Second line of defence behind proxy.ts: any dashboard page or API that
 * runs in a production build answers 404.
 * Replace with real auth before any deployment.
 */
export function isLocalOnlyAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}

/**
 * For dashboard pages (server components): renders the 404 page in production.
 * Pages hold no data (they fetch the dashboard APIs below); the Host check for
 * page requests is done by proxy.ts.
 */
export function assertLocalOnly(): void {
  if (!isLocalOnlyAllowed()) notFound();
}

/**
 * For dashboard route handlers: 404 in production or when the request is not
 * addressed to this machine, 403 for a cross-site write; otherwise null.
 */
export function localOnlyResponse(request: Request): Response | null {
  if (!isLocalOnlyAllowed() || !isLoopbackRequest(request)) {
    return new Response("Not found", { status: 404 });
  }
  if (isCrossSiteWrite(request)) return new Response("Forbidden", { status: 403 });
  return null;
}
