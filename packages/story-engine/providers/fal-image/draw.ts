/** One picture to ask for. The input is the model's own, as its page says. */
export type DrawRequest = { endpoint: string; input: Record<string, unknown>; signal: AbortSignal };

/** The address is short-lived. The size is null unless the service gave both sides. */
export type DrawnPicture = { url: string; mimeType: string; width: number | null; height: number | null };

/** `costUsd` is null when the service did not report one. */
export type Drawn = { picture: DrawnPicture; requestId: string; costUsd: number | null };

/** Draws one picture and waits for it. Everything it throws is a ProviderError in our own words. */
export type Draw = (request: DrawRequest) => Promise<Drawn>;
