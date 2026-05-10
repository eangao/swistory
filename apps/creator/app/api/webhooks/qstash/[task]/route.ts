import { NextResponse } from 'next/server';

// Phase 1H+: POST /api/webhooks/qstash/[task] — verify signature
// (verifyQstashSignature from @swistory/shared/queues/qstash), dispatch
// to the correct task handler. Tasks: 'illustrate', 'export-pdf', etc.
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ task: string }> },
) {
  const { task } = await params;
  return NextResponse.json(
    { error: `QStash task '${task}' not implemented (Phase 1H+)` },
    { status: 501 },
  );
}
