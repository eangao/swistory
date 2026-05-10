import { NextResponse } from 'next/server';

// Phase 1F: POST /api/webhooks/clerk — verify Svix signature, handle
// 'user.created' (insert users row + default subscriptions row tier='byok',
// status='trialing') and 'user.updated' / 'user.deleted'.
export async function POST() {
  return NextResponse.json(
    { error: 'Clerk webhook not implemented (Phase 1F)' },
    { status: 501 },
  );
}
