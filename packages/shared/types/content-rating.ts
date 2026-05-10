/**
 * Content rating system — required from Phase 1 day one.
 * Mirrors the Postgres enum in `lib/db/schema/stories.ts`.
 *
 *   K = Kids 3–12
 *   T = Teen 13–17
 *   M = Mature 18+
 *
 * Decision 2026-05-10.04c: Vision review (`ContentReviewer.reviewImage`) is
 * invoked ONLY when the target rating is 'K' in Phase 1. T and M skip the
 * vision pass to keep per-story cost under $0.80. See DEFERRED.md.
 */
export type ContentRating = 'K' | 'T' | 'M';

export const CONTENT_RATING_VALUES = ['K', 'T', 'M'] as const satisfies readonly ContentRating[];

export const CONTENT_RATING_LABELS: Record<ContentRating, string> = {
  K: 'Kids (3–12)',
  T: 'Teen (13–17)',
  M: 'Mature (18+)',
};

export function requiresVisionReview(targetRating: ContentRating): boolean {
  // Decision 2026-05-10.04c: K-only in Phase 1.
  return targetRating === 'K';
}
