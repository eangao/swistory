import { pgTable, uuid, text, timestamp, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';

export const subscriptionTierEnum = pgEnum('subscription_tier', [
  'byok',
  'starter',
  'creator',
  'pro',
  'agency',
]);

export const subscriptionStatusEnum = pgEnum('subscription_status', [
  'trialing',
  'active',
  'past_due',
  'canceled',
  'unpaid',
]);

export const subscriptions = pgTable('subscriptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id).unique().notNull(),
  paymongoCustomerId: text('paymongo_customer_id'),
  paymongoSubscriptionId: text('paymongo_subscription_id'),
  tier: subscriptionTierEnum('tier').default('byok').notNull(),
  status: subscriptionStatusEnum('status').default('trialing').notNull(),
  currentPeriodStart: timestamp('current_period_start'),
  currentPeriodEnd: timestamp('current_period_end'),

  // BYOK keys are stored encrypted via pgcrypto's pgp_sym_encrypt (BYOK_ENCRYPTION_KEY).
  // Decrypted only at the moment of API call inside the AI abstraction layer.
  // Never logged in plaintext.
  byokGeminiKey: text('byok_gemini_key'),
  byokAnthropicKey: text('byok_anthropic_key'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export type Subscription = typeof subscriptions.$inferSelect;
export type NewSubscription = typeof subscriptions.$inferInsert;
export type SubscriptionTier = (typeof subscriptionTierEnum.enumValues)[number];
export type SubscriptionStatus = (typeof subscriptionStatusEnum.enumValues)[number];
