import { notFound } from "next/navigation";

/**
 * The dashboard has NO login yet (LOCAL-BUILD-PLAN.md §2, §7.6).
 * Second line of defence behind proxy.ts: any dashboard page or API that
 * runs in a production build answers 404.
 * Replace with real auth before any deployment.
 */
export function isLocalOnlyAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}

/** For dashboard pages (server components): renders the 404 page in production. */
export function assertLocalOnly(): void {
  if (!isLocalOnlyAllowed()) notFound();
}

/** For dashboard route handlers: returns a 404 Response in production, else null. */
export function localOnlyResponse(): Response | null {
  if (isLocalOnlyAllowed()) return null;
  return new Response("Not found", { status: 404 });
}
