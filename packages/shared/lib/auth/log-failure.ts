const EMAIL = /[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+/g;

/**
 * A failed sign in call, for the server log: its code and message only. Supabase can quote the
 * address it was given, so anything shaped like one is removed.
 */
export function logAuthFailure(what: string, failure: unknown) {
  const { code, message } = (failure ?? {}) as { code?: unknown; message?: unknown };

  console.error(`${what} failed`, {
    code: typeof code === "string" ? code : "unknown",
    message: typeof message === "string" ? message.replace(EMAIL, "[email]") : "no message",
  });
}
