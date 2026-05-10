import type { ContentRating } from '../../../types/content-rating';

export interface ReviewResult {
  passed: boolean;
  /** e.g. ['violence', 'inappropriate-for-K-rating'] */
  flags: string[];
  suggestedRating?: ContentRating;
}

/**
 * ContentReviewer — Vision-based safety check on generated images and a
 * text-based check on generated story text. Default impl: Claude Vision.
 *
 * Decision 2026-05-10.04c: `reviewImage` is invoked ONLY when targetRating
 * is 'K' in Phase 1. Callers MUST guard with `requiresVisionReview()` from
 * `types/content-rating`. T and M images skip the vision pass to keep
 * per-story cost under the $0.80 ceiling.
 */
export interface ContentReviewer {
  reviewImage(imageUrl: string, targetRating: ContentRating): Promise<ReviewResult>;
  reviewText(text: string, targetRating: ContentRating): Promise<ReviewResult>;
}
