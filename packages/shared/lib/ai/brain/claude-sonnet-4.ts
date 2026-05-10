import Anthropic from '@anthropic-ai/sdk';
import type { StoryBrain } from './interface';
import type { ContentRating } from '../../../types/content-rating';
import type { StoryInput, StoryDraft, PageContent } from '../../../types/story';

const MODEL = 'claude-sonnet-4-6';

/**
 * Claude Sonnet 4 implementation of StoryBrain.
 *
 * Phase 1 scope: skeleton only. Real prompt engineering, tool-use schema,
 * and JSON-mode response parsing land in Phase 1G (story creation flow).
 */
export class ClaudeSonnet4Brain implements StoryBrain {
  private client: Anthropic;

  constructor(apiKey: string = process.env.ANTHROPIC_API_KEY ?? '') {
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY is required for ClaudeSonnet4Brain');
    }
    this.client = new Anthropic({ apiKey });
  }

  async generateStory(_input: StoryInput): Promise<StoryDraft> {
    throw new Error('ClaudeSonnet4Brain.generateStory not implemented (Phase 1G)');
  }

  async editPage(
    _storyId: string,
    _pageNumber: number,
    _instruction: string,
  ): Promise<PageContent> {
    throw new Error('ClaudeSonnet4Brain.editPage not implemented (Phase 1I)');
  }

  async generateDescription(_story: StoryDraft): Promise<string> {
    throw new Error('ClaudeSonnet4Brain.generateDescription not implemented (Phase 1G)');
  }

  async generateTags(_story: StoryDraft): Promise<string[]> {
    throw new Error('ClaudeSonnet4Brain.generateTags not implemented (Phase 1G)');
  }

  async rateContent(_story: StoryDraft): Promise<ContentRating> {
    throw new Error('ClaudeSonnet4Brain.rateContent not implemented (Phase 1G)');
  }
}

export const STORY_BRAIN_MODEL = MODEL;
