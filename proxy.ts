// Replace with real auth before any deployment.
//
// The dashboard has no login yet (LOCAL-BUILD-PLAN.md §7.6). In a production
// build every dashboard page and dashboard API answers 404, so it can never go
// online unprotected by accident. Each dashboard page/route also calls
// lib/local-only.ts as a second check in case this matcher is ever wrong.
import { NextResponse, type NextRequest } from "next/server";

export function proxy(_request: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return new NextResponse("Not found", { status: 404 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard", "/dashboard/:path*", "/api/dashboard/:path*"],
};
