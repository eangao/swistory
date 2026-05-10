import { eq } from 'drizzle-orm';
import { db } from '../db';
import { apiCosts, type NewApiCost } from '../db/schema/api-costs';

export type CostProvider = 'claude' | 'imagen' | 'claude-vision';

export type CostOperation =
  | 'generate-story'
  | 'generate-description'
  | 'generate-tags'
  | 'rate-content'
  | 'edit-page'
  | 'generate-image'
  | 'generate-character-ref'
  | 'generate-cover'
  | 'review-image'
  | 'review-text';

export interface LogCostInput {
  userId?: string;
  storyId?: string;
  provider: CostProvider;
  operation: CostOperation;
  costUsd: number;
  metadata?: Record<string, unknown>;
}

/**
 * Log a single API cost event.
 *
 * Wired into every Claude / Imagen / Claude-Vision call so the sum of
 * `api_costs.costUsd` for a story matches `stories.generation_cost`.
 * (DoD #8.) Risk #3 (cost ceiling) mitigation: this table is the
 * single source of truth for the $0.80/story budget check.
 */
export async function logCost(input: LogCostInput): Promise<void> {
  const row: NewApiCost = {
    userId: input.userId,
    storyId: input.storyId,
    provider: input.provider,
    operation: input.operation,
    costUsd: input.costUsd.toString(),
    metadata: input.metadata,
  };
  await db.insert(apiCosts).values(row);
}

/**
 * Sum of api_costs.costUsd for a story. Used by Phase 1G to set
 * `stories.generation_cost` and by Phase 1O DoD #8 to assert parity.
 */
export async function totalCostForStory(storyId: string): Promise<number> {
  const rows = await db
    .select({ cost: apiCosts.costUsd })
    .from(apiCosts)
    .where(eq(apiCosts.storyId, storyId));
  return rows.reduce((sum, r) => sum + Number(r.cost), 0);
}
