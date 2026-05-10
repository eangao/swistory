import { pgTable, uuid, text, jsonb, timestamp } from 'drizzle-orm/pg-core';
import { stories } from './stories';

export const storyCharacters = pgTable('story_characters', {
  id: uuid('id').primaryKey().defaultRandom(),
  storyId: uuid('story_id')
    .references(() => stories.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  // Detailed visual description: hair, clothing, build, distinguishing features.
  // Injected into Imagen prompt for character-consistency.
  description: text('description').notNull(),
  // Array of R2 URLs for the 3 generated reference images (front / side / expression).
  referenceImages: jsonb('reference_images').$type<string[]>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export type StoryCharacter = typeof storyCharacters.$inferSelect;
export type NewStoryCharacter = typeof storyCharacters.$inferInsert;
