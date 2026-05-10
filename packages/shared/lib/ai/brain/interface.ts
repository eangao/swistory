import type { ContentRating } from '../../../types/content-rating';
import type { StoryInput, StoryDraft, PageContent } from '../../../types/story';

/**
 * StoryBrain — the LLM that takes a creator prompt and produces a structured
 * StoryDraft (title, per-page text, character descriptions, illustration prompts,
 * AI-suggested content rating). Default impl: Claude Sonnet 4.
 *
 * Switching providers (e.g. to GPT-5 or Gemini Pro) must be a config change
 * in `apps/creator/...`, not a rewrite. Always inject the implementation;
 * never import the SDK directly outside the impl file.
 */
export interface StoryBrain {
  generateStory(input: StoryInput): Promise<StoryDraft>;
  editPage(storyId: string, pageNumber: number, instruction: string): Promise<PageContent>;
  generateDescription(story: StoryDraft): Promise<string>;
  generateTags(story: StoryDraft): Promise<string[]>;
  rateContent(story: StoryDraft): Promise<ContentRating>;
}

export type { StoryInput, StoryDraft, PageContent, ContentRating };
