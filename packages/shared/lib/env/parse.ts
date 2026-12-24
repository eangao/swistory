import type { z } from "zod";

/**
 * Parses env values against a schema. A missing or bad value throws one error that names every
 * such variable once, and never a value.
 */
export function parseEnv<TSchema extends z.ZodType>(
  schema: TSchema,
  source: Record<string, string | undefined>,
): z.infer<TSchema> {
  const result = schema.safeParse(source);

  if (!result.success) {
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];

    throw new Error(`Missing or invalid environment variables: ${names.join(", ")}. See .env.example.`);
  }

  return result.data;
}
