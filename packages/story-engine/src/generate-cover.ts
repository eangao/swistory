import type { ImageGenerator } from '@swistory/shared/ai/image';
import type { StoryDraft } from '@swistory/shared/types/story';

/**
 * Phase 1H: cover art generation. Uses the same style + character refs as
 * the body illustrations. Result uploaded to R2 and persisted to
 * stories.cover_image_url.
 */
export async function generateCover(
  _images: ImageGenerator,
  _story: StoryDraft,
  _style: string,
): Promise<string> {
  throw new Error('generateCover not implemented (Phase 1H)');
}
