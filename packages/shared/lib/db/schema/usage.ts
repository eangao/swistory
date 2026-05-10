import { pgTable, uuid, integer, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

export const usage = pgTable('usage', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').references(() => users.id).notNull(),
  periodStart: timestamp('period_start').notNull(),
  periodEnd: timestamp('period_end').notNull(),
  pagesGenerated: integer('pages_generated').default(0).notNull(),
  storiesCreated: integer('stories_created').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export type Usage = typeof usage.$inferSelect;
export type NewUsage = typeof usage.$inferInsert;
