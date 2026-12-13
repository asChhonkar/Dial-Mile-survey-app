// Replace with real auth before real users see the form.
//
// The dashboard has no login yet (LOCAL-BUILD-PLAN.md §7.6). In a production
// build every dashboard page and dashboard API answers 404, so it can never go
// online unprotected by accident. In dev it answers only requests addressed to
// this machine (lib/loopback.ts) and refuses cross-site writes. Each dashboard
// page/route also calls lib/local-only.ts as a second check in case this
// matcher is ever wrong.
//
// One exception, for the partner preview (DEPLOY-PLAN.md §4.2): when
// DASHBOARD_PREVIEW_OPEN is exactly "1", the dashboard is open to anyone who
// has the address. Writes from other sites are still refused.
import { NextResponse, type NextRequest } from "next/server";
import { isCrossSiteWrite, isDashboardPreviewOpen, isLoopbackRequest } from "@/lib/loopback";

export function proxy(request: NextRequest) {
  if (isDashboardPreviewOpen()) {
    if (isCrossSiteWrite(request, { ownHostOnly: true })) {
      return new NextResponse("Forbidden", { status: 403 });
    }
    return NextResponse.next();
  }
  if (process.env.NODE_ENV === "production" || !isLoopbackRequest(request)) {
    return new NextResponse("Not found", { status: 404 });
  }
  if (isCrossSiteWrite(request)) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard", "/dashboard/:path*", "/api/dashboard/:path*"],
};
