// Pure helpers shared by proxy.ts and lib/local-only.ts (no server-only import,
// so the proxy can use them). The dashboard has no login, so in dev it must only
// answer requests addressed to this machine: this blocks other devices on the
// same Wi-Fi, DNS-rebinding pages (their Host header is the attacker's domain)
// and cross-site POSTs from other tabs.

/**
 * Partner-preview switch (DEPLOY-PLAN.md §4.2). Only the exact value "1" turns
 * it on. While it is on the dashboard is open to anyone who has the address:
 * no login, in production too. Off or missing: local only, 404 in production.
 * Remove it (and add a real login) before any real user sees the form.
 */
export function isDashboardPreviewOpen(): boolean {
  return process.env.DASHBOARD_PREVIEW_OPEN === "1";
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/** Hostname without port; handles "[::1]:3000" and "localhost:3000". */
export function hostnameOf(hostHeader: string): string {
  const h = hostHeader.trim().toLowerCase();
  if (h.startsWith("[")) {
    const end = h.indexOf("]");
    return end === -1 ? h : h.slice(0, end + 1);
  }
  return h.split(":")[0];
}

export function isLoopbackHostname(hostname: string): boolean {
  return LOOPBACK.has(hostname.toLowerCase());
}

/**
 * True when the request is addressed to this machine: both the Host header
 * (when present) and the URL's hostname must be loopback names.
 */
export function isLoopbackRequest(req: Request): boolean {
  let urlHost: string;
  try {
    urlHost = new URL(req.url).hostname;
  } catch {
    return false;
  }
  if (!isLoopbackHostname(urlHost)) return false;
  const host = req.headers.get("host");
  return host === null || isLoopbackHostname(hostnameOf(host));
}

/**
 * True when a state-changing request comes from another site. Browsers send
 * Origin on cross-origin POSTs and Sec-Fetch-Site on all modern requests.
 *
 * Local mode: the Origin must be a loopback name. Preview mode (`ownHostOnly`):
 * the Origin must be the very host the request was addressed to.
 */
export function isCrossSiteWrite(req: Request, opts: { ownHostOnly?: boolean } = {}): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return false;
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return true;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const o = new URL(origin);
    if (opts.ownHostOnly) return o.host.toLowerCase() !== ownHost(req);
    return !isLoopbackHostname(o.hostname);
  } catch {
    return true;
  }
}

/** Host (with port) the request was addressed to: the Host header, else the URL. */
function ownHost(req: Request): string {
  const header = req.headers.get("host");
  if (header) return header.trim().toLowerCase();
  try {
    return new URL(req.url).host.toLowerCase();
  } catch {
    return "";
  }
}
