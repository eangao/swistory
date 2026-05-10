import { NextResponse } from 'next/server';

// Phase 1H: POST /api/stories/[id]/illustrate — set status to 'illustrating',
// enqueue QStash job that runs the Imagen 3 character-ref + per-page + cover
// pipeline. Vision review on each image guarded by requiresVisionReview()
// (K-only per Decision 2026-05-10.04c).
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return NextResponse.json(
    { error: `POST /api/stories/${id}/illustrate not implemented (Phase 1H)` },
    { status: 501 },
  );
}
