import type { ImageGenerator, ImageOptions, ImageResult } from './interface';
import type { CharacterDescription, StoryDraft } from '../../../types/story';

/**
 * Imagen 3 implementation of ImageGenerator (Google Cloud Vertex AI).
 *
 * Phase 1 scope: skeleton only. Real Vertex AI client wiring, prompt assembly,
 * character-ref injection, and R2 upload happen in Phase 1H (illustration pipeline).
 */
export class Imagen3Generator implements ImageGenerator {
  constructor(
    private readonly projectId: string = process.env.GOOGLE_CLOUD_PROJECT_ID ?? '',
  ) {
    if (!projectId) {
      throw new Error('GOOGLE_CLOUD_PROJECT_ID is required for Imagen3Generator');
    }
  }

  async generateImage(_prompt: string, _options: ImageOptions): Promise<ImageResult> {
    throw new Error('Imagen3Generator.generateImage not implemented (Phase 1H)');
  }

  async generateCharacterRef(
    _character: CharacterDescription,
    _style: string,
  ): Promise<ImageResult[]> {
    throw new Error('Imagen3Generator.generateCharacterRef not implemented (Phase 1H)');
  }

  async generateCover(_story: StoryDraft, _style: string): Promise<ImageResult> {
    throw new Error('Imagen3Generator.generateCover not implemented (Phase 1H)');
  }
}

export const IMAGE_GENERATOR_MODEL = 'imagen-3.0-generate-002';
