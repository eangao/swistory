import { pgTable, uuid, text, jsonb, timestamp, numeric } from 'drizzle-orm/pg-core';
import { users } from './users';
import { stories } from './stories';

export const apiCosts = pgTable('api_costs', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id),
  storyId: uuid('story_id').references(() => stories.id),

  // 'claude' | 'imagen' | 'claude-vision'
  provider: text('provider').notNull(),
  // 'generate-story' | 'generate-image' | 'review-image' | 'generate-cover' | 'generate-character-ref' | etc.
  operation: text('operation').notNull(),
  costUsd: numeric('cost_usd', { precision: 10, scale: 6 }).notNull(),
  metadata: jsonb('metadata').$type<Record<string, unknown>>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export type ApiCost = typeof apiCosts.$inferSelect;
export type NewApiCost = typeof apiCosts.$inferInsert;
