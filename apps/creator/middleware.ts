// Phase 1F lands the real Clerk middleware here.
// Skeleton no-op so the file exists in the spec'd location and Next picks it up
// without runtime auth gating — every route is currently public until Phase 1F.
import { NextResponse } from 'next/server';

export function middleware() {
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api/webhooks|_next/static|_next/image|favicon.ico).*)'],
};
