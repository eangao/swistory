import type { StoryBrain } from '@swistory/shared/ai/brain';
import type { StoryInput, StoryDraft } from '@swistory/shared/types/story';

/**
 * Phase 1G: assemble the StoryBrain prompt, invoke generateStory(),
 * persist to stories + story_pages + story_characters, log api_costs.
 */
export async function generateStoryDraft(
  _brain: StoryBrain,
  _input: StoryInput,
): Promise<StoryDraft> {
  throw new Error('generateStoryDraft not implemented (Phase 1G)');
}
