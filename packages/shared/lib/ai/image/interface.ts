import type { CharacterDescription, StoryDraft } from '../../../types/story';

export interface ImageOptions {
  width: number;
  height: number;
  style: string;
  /** R2 URLs of character ref images for character-consistency injection. */
  characterReferences?: string[];
}

export interface ImageResult {
  /** R2 URL after upload. */
  url: string;
  costUsd: number;
  metadata: Record<string, unknown>;
}

/**
 * ImageGenerator — produces illustrations, character references, and cover art.
 * Default impl: Imagen 3.
 *
 * Risk #2 (character consistency): `generateCharacterRef` returns 3 reference
 * images per character; `generateImage` accepts `characterReferences` to inject
 * those refs into subsequent prompts.
 */
export interface ImageGenerator {
  generateImage(prompt: string, options: ImageOptions): Promise<ImageResult>;
  /** Returns 3 reference images: front / side / expression. */
  generateCharacterRef(character: CharacterDescription, style: string): Promise<ImageResult[]>;
  generateCover(story: StoryDraft, style: string): Promise<ImageResult>;
}
