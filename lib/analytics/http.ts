/** Small response helpers shared by the /api/dashboard/* route handlers. */
export const NO_STORE = { "Cache-Control": "no-store" } as const;

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

/** Logs the real error server-side; the browser only sees {error:"db"}. */
export function dbError(route: string, e: unknown): Response {
  console.error(`${route}: db error:`, e instanceof Error ? e.message : e);
  return json({ error: "db" }, 500);
}
