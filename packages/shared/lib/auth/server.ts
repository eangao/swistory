/**
 * Server-side auth wrapper.
 *
 * The ONLY file that may import `@clerk/nextjs/server`. Every other file
 * in the app calls these functions instead of importing Clerk directly.
 * This makes Clerk-substitution a single-file change.
 *
 * Phase 1 scope: skeleton only. Real impl wired in Phase 1F.
 */
export interface AuthSession {
  userId: string;
  clerkId: string;
  email: string;
}

export async function getAuthSession(): Promise<AuthSession | null> {
  throw new Error('getAuthSession not implemented (Phase 1F)');
}

export async function requireAuthSession(): Promise<AuthSession> {
  const session = await getAuthSession();
  if (!session) {
    throw new Error('Unauthenticated');
  }
  return session;
}
