import type { SubscriptionTier } from '../db/schema/subscriptions';

export interface CheckoutSessionInput {
  userId: string;
  tier: SubscriptionTier;
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutSession {
  /** Hosted checkout URL the creator is redirected to. */
  url: string;
  externalCheckoutId: string;
}

export interface PaymentsProvider {
  createCheckoutSession(input: CheckoutSessionInput): Promise<CheckoutSession>;
  cancelSubscription(externalSubscriptionId: string): Promise<void>;
}
