// Stands in for next/navigation in a test:
// vi.mock("next/navigation", () => import("@/testing/navigation"));

class RedirectError extends Error {
  constructor(readonly path: string) {
    super(`Redirect to ${path}`);
  }
}

/** Stops the caller, as Next's own redirect does. */
export function redirect(path: string): never {
  throw new RedirectError(path);
}

/** The address `run` redirects to. Any other error is thrown on; no redirect at all is an error. */
export async function redirectFrom(run: () => unknown): Promise<string> {
  try {
    await run();
  } catch (error) {
    if (error instanceof RedirectError) return error.path;
    throw error;
  }
  throw new Error("It did not redirect");
}
