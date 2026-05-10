import type { ContentRating } from './content-rating';

export interface StoryInput {
  prompt: string;                   // max 2000 chars
  genre?: string;
  targetAudience: string;
  pageCount: number;                // 5–50
  illustrationStyle: string;
  language: string;                 // 'en' for Phase 1
  creatorRating: ContentRating;
}

export interface CharacterDescription {
  name: string;
  description: string;              // detailed visual: hair, clothing, build, distinguishing features
}

export interface PageContent {
  pageNumber: number;
  text: string;
  sceneDescription: string;
  illustrationPrompt: string;
}

export interface StoryDraft {
  title: string;
  description: string;
  pages: PageContent[];
  characters: CharacterDescription[];
  aiRating: ContentRating;          // AI's own assessment of the generated content
  estimatedCostUsd: number;
}
