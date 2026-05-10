import { pgTable, uuid, text, integer, timestamp } from 'drizzle-orm/pg-core';
import { stories } from './stories';

export const storyPages = pgTable('story_pages', {
  id: uuid('id').primaryKey().defaultRandom(),
  storyId: uuid('story_id')
    .references(() => stories.id, { onDelete: 'cascade' })
    .notNull(),
  pageNumber: integer('page_number').notNull(),
  textContent: text('text_content').notNull(),
  illustrationUrl: text('illustration_url'),
  illustrationPrompt: text('illustration_prompt'),

  // Layout templates: 'full' | 'split' | 'alternating' | 'text-only'
  layoutTemplate: text('layout_template').default('split').notNull(),

  // Per-page regeneration cap (max 3). Locked by Decision 2026-05-10.04a — explicit
  // column rather than jsonb metadata to keep the schema lean and indexable.
  regenerationCount: integer('regeneration_count').default(0).notNull(),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export type StoryPage = typeof storyPages.$inferSelect;
export type NewStoryPage = typeof storyPages.$inferInsert;
export type LayoutTemplate = 'full' | 'split' | 'alternating' | 'text-only';
