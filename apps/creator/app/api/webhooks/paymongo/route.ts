import { NextResponse } from 'next/server';

// Phase 1K: POST /api/webhooks/paymongo — verify signature, handle
// subscription lifecycle events. Test mode through Phases 1A–1K
// (Decision 2026-05-10.04b); live mode flip in Phase 1O.
export async function POST() {
  return NextResponse.json(
    { error: 'PayMongo webhook not implemented (Phase 1K)' },
    { status: 501 },
  );
}
