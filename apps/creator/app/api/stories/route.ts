import { NextResponse } from 'next/server';

// Phase 1G: POST /api/stories — Zod-validate StoryInput, quota check, call
// StoryBrain.generateStory, persist stories + story_pages + story_characters,
// log api_costs, return story id.
export async function POST() {
  return NextResponse.json(
    { error: 'POST /api/stories not implemented (Phase 1G)' },
    { status: 501 },
  );
}
