import type { ImageGenerator } from '@swistory/shared/ai/image';
import type { ContentReviewer } from '@swistory/shared/ai/reviewer';

/**
 * Phase 1H: per-character ref generation (3 each), per-page illustration
 * generation in parallel batches of 5–10, character-ref injection for
 * consistency, Vision review on each (K-only per Decision 2026-05-10.04c),
 * R2 upload + storyPages.illustrationUrl persistence.
 */
export async function generateIllustrations(
  _images: ImageGenerator,
  _reviewer: ContentReviewer,
  _storyId: string,
): Promise<{ pageCount: number; totalCostUsd: number }> {
  throw new Error('generateIllustrations not implemented (Phase 1H)');
}
