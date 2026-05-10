import Anthropic from '@anthropic-ai/sdk';
import type { ContentReviewer, ReviewResult } from './interface';
import type { ContentRating } from '../../../types/content-rating';

const MODEL = 'claude-sonnet-4-6';

/**
 * Claude Vision implementation of ContentReviewer.
 *
 * Phase 1 scope: skeleton only. Real Vision-prompt assembly + flag taxonomy
 * wiring lands in Phase 1H (after illustration pipeline produces real images).
 */
export class ClaudeVisionReviewer implements ContentReviewer {
  private client: Anthropic;

  constructor(apiKey: string = process.env.ANTHROPIC_API_KEY ?? '') {
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY is required for ClaudeVisionReviewer');
    }
    this.client = new Anthropic({ apiKey });
  }

  async reviewImage(_imageUrl: string, _targetRating: ContentRating): Promise<ReviewResult> {
    throw new Error('ClaudeVisionReviewer.reviewImage not implemented (Phase 1H)');
  }

  async reviewText(_text: string, _targetRating: ContentRating): Promise<ReviewResult> {
    throw new Error('ClaudeVisionReviewer.reviewText not implemented (Phase 1G)');
  }
}

export const CONTENT_REVIEWER_MODEL = MODEL;
