import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  numeric,
  pgEnum,
} from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * Content rating system — required from day one.
 * K = Kids 3–12, T = Teen 13–17, M = Mature 18+
 */
export const contentRatingEnum = pgEnum('content_rating', ['K', 'T', 'M']);

export const storyStatusEnum = pgEnum('story_status', [
  'draft',
  'illustrating',
  'ready',
  'published',
  'archived',
]);

export const stories = pgTable('stories', {
  id: uuid('id').primaryKey().defaultRandom(),
  creatorId: uuid('creator_id').references(() => users.id).notNull(),
  title: text('title').notNull(),
  description: text('description'),
  genre: text('genre'),
  targetAudience: text('target_audience'),
  pageCount: integer('page_count').notNull(),
  illustrationStyle: text('illustration_style'),
  language: text('language').default('en').notNull(),

  // Content rating — REQUIRED from day one (Phase 1 baseline).
  contentRating: contentRatingEnum('content_rating').notNull(),
  creatorRating: contentRatingEnum('creator_rating').notNull(),
  aiRating: contentRatingEnum('ai_rating'),

  // Kids-platform routing flag. Phase 3 reads this; Phase 1 always writes default false.
  kidsApproved: boolean('kids_approved').default(false).notNull(),

  status: storyStatusEnum('status').default('draft').notNull(),
  coverImageUrl: text('cover_image_url'),
  generationCost: numeric('generation_cost', { precision: 10, scale: 4 }),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  publishedAt: timestamp('published_at'),
});

export type Story = typeof stories.$inferSelect;
export type NewStory = typeof stories.$inferInsert;
export type ContentRating = (typeof contentRatingEnum.enumValues)[number];
export type StoryStatus = (typeof storyStatusEnum.enumValues)[number];
