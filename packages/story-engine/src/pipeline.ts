import type { StoryBrain } from '@swistory/shared/ai/brain';
import type { ImageGenerator } from '@swistory/shared/ai/image';
import type { ContentReviewer } from '@swistory/shared/ai/reviewer';
import type { StoryInput, StoryDraft } from '@swistory/shared/types/story';

/**
 * StoryEnginePipeline orchestrates the three AI providers:
 *   1. StoryBrain      — turns prompt into structured StoryDraft
 *   2. ImageGenerator  — turns characters + scenes into illustrations
 *   3. ContentReviewer — vision-checks each illustration (K-only per 04c)
 *
 * Phase 1H wires the real implementation. The interface stays here so app
 * code can depend on it from day one.
 */
export interface StoryEnginePipeline {
  buildDraft(input: StoryInput): Promise<StoryDraft>;
  illustrate(storyId: string): Promise<{ pageCount: number; totalCostUsd: number }>;
}

export interface StoryEngineDeps {
  brain: StoryBrain;
  images: ImageGenerator;
  reviewer: ContentReviewer;
}

export function createPipeline(_deps: StoryEngineDeps): StoryEnginePipeline {
  return {
    async buildDraft(_input: StoryInput): Promise<StoryDraft> {
      throw new Error('StoryEnginePipeline.buildDraft not implemented (Phase 1G)');
    },
    async illustrate(_storyId: string): Promise<{ pageCount: number; totalCostUsd: number }> {
      throw new Error('StoryEnginePipeline.illustrate not implemented (Phase 1H)');
    },
  };
}
