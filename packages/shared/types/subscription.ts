import type { SubscriptionTier } from '../lib/db/schema/subscriptions';

export interface TierLimits {
  /** Pages allowed per billing period. */
  pages: number;
  /** USD price per month. */
  priceUsd: number;
  /** Display name. */
  label: string;
  /** Marketing notes. */
  notes: string;
}

/** Pricing + quotas per tier (build prompt §subscription tiers). */
export const TIER_LIMITS: Record<SubscriptionTier, TierLimits> = {
  byok: {
    pages: 50,
    priceUsd: 9,
    label: 'BYOK',
    notes: 'Bring your own Gemini + Anthropic keys; AI cost passes through to user.',
  },
  starter: {
    pages: 100,
    priceUsd: 15,
    label: 'Starter',
    notes: 'swiStory-managed keys.',
  },
  creator: {
    pages: 300,
    priceUsd: 29,
    label: 'Creator',
    notes: 'Premium illustration styles included.',
  },
  pro: {
    pages: 800,
    priceUsd: 59,
    label: 'Pro',
    notes: 'Priority queue.',
  },
  agency: {
    pages: 2500,
    priceUsd: 119,
    label: 'Agency',
    notes: 'Plus 5 team seats (seats UI ships post-MVP).',
  },
};

/** Overage allowance: 10% grace before block. */
export const OVERAGE_GRACE_PCT = 0.1;

/** Overage price per page beyond limit, billed at next cycle. */
export const OVERAGE_PRICE_USD_PER_PAGE = 0.1;

export function computeQuotaCeiling(tier: SubscriptionTier): number {
  return Math.floor(TIER_LIMITS[tier].pages * (1 + OVERAGE_GRACE_PCT));
}
