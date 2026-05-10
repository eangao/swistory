import { NextResponse } from 'next/server';

// Phase 1J: GET /api/stories/[id]/export/pdf — render via @react-pdf/renderer
// (300 DPI, embedded fonts, watermark on free tiers). Cache in R2; regenerate
// on edit. Async via QStash for stories >20 pages.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return NextResponse.json(
    { error: `GET /api/stories/${id}/export/pdf not implemented (Phase 1J)` },
    { status: 501 },
  );
}
