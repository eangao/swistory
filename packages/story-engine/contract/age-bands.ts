import type { AgeBand, PageCount } from "@swistory/shared/db/values";

export type AgeBandRules = {
  /** A hard limit: the schemas refuse more, and every layout must hold it. */
  maxWordsPerPage: number;
  /** What the writing aims at. */
  targetWords: { min: number; max: number };
  suggestedPageCount: PageCount;
  /** The line shown beside the band. */
  description: string;
};

export const AGE_BANDS: Record<AgeBand, AgeBandRules> = {
  "3-5": {
    maxWordsPerPage: 25,
    targetWords: { min: 10, max: 20 },
    suggestedPageCount: 6,
    description: "A sentence or two per page, read aloud to them.",
  },
  "6-8": {
    maxWordsPerPage: 50,
    targetWords: { min: 20, max: 40 },
    suggestedPageCount: 10,
    description: "Short paragraphs, starting to read alone.",
  },
  "9-12": {
    maxWordsPerPage: 90,
    targetWords: { min: 40, max: 70 },
    suggestedPageCount: 14,
    description: "Fuller pages, reads alone.",
  },
};
