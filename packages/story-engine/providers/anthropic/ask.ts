import type { z } from "zod";
import type { AnthropicModel } from "./models";

/** How hard the model works on an answer. */
export type Effort = "low" | "medium" | "high";

/** A picture's bytes in base64. Never its address, which the service is not to fetch. */
export type AskPicture = { mimeType: string; data: string };

/** An assistant's content is an earlier reply's `content`, given back as it came. */
export type AskMessage =
  | { role: "user"; text: string; picture?: AskPicture }
  | { role: "assistant"; content: unknown };

export type AskRequest = {
  model: AnthropicModel;
  effort: Effort;
  system: string;
  messages: AskMessage[];
  /** The shape asked for. The answer is not checked against it: that is the caller's. */
  shape: z.ZodType;
  /** The room for the answer, the model's thinking included. */
  maxTokens: number;
  /** Needed for an answer that may take minutes. */
  stream?: boolean;
  signal?: AbortSignal;
};

export type Usage = { inputTokens: number; outputTokens: number };

export type AskReply = { usage: Usage; model: string; requestId: string | null } & (
  | {
      ending: "answered";
      answer: unknown;
      /** Every block as it came. */
      content: unknown;
    }
  /** It ran out of room, or the shape could not be held. */
  | { ending: "no_answer" }
  | { ending: "refused" }
);

/** Sends one request. An adapter takes this function, so a test can pass recorded answers. */
export type Ask = (request: AskRequest) => Promise<AskReply>;
