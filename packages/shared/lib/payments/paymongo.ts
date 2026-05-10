import type { CheckoutSession, CheckoutSessionInput, PaymentsProvider } from './interface';
import type { SubscriptionTier } from '../db/schema/subscriptions';

/**
 * PayMongo implementation of PaymentsProvider.
 *
 * Decision 2026-05-10.04b: TEST MODE through Phases 1A–1K.
 * Live mode flip happens inside Phase 1O after DoD items 1–8 pass.
 * Same 5 product/price IDs are reused across both modes (set in PayMongo dashboard,
 * mirrored via PAYMONGO_PRICE_* env vars).
 *
 * Phase 1 scope: skeleton only. Real PayMongo Subscriptions API wiring
 * lands in Phase 1K.
 */

const PRICE_ENV_BY_TIER: Record<SubscriptionTier, string> = {
  byok: 'PAYMONGO_PRICE_BYOK',
  starter: 'PAYMONGO_PRICE_STARTER',
  creator: 'PAYMONGO_PRICE_CREATOR',
  pro: 'PAYMONGO_PRICE_PRO',
  agency: 'PAYMONGO_PRICE_AGENCY',
};

export class PayMongoProvider implements PaymentsProvider {
  constructor(private readonly secretKey: string = process.env.PAYMONGO_SECRET_KEY ?? '') {
    if (!secretKey) {
      throw new Error('PAYMONGO_SECRET_KEY is required for PayMongoProvider');
    }
  }

  async createCheckoutSession(_input: CheckoutSessionInput): Promise<CheckoutSession> {
    throw new Error('PayMongoProvider.createCheckoutSession not implemented (Phase 1K)');
  }

  async cancelSubscription(_externalSubscriptionId: string): Promise<void> {
    throw new Error('PayMongoProvider.cancelSubscription not implemented (Phase 1K)');
  }
}

export function priceIdForTier(tier: SubscriptionTier): string {
  const envName = PRICE_ENV_BY_TIER[tier];
  const value = process.env[envName];
  if (!value) {
    throw new Error(`Missing env ${envName} — configure PayMongo price ID for tier ${tier}`);
  }
  return value;
}
