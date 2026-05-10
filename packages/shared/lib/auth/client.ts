/**
 * Client-side auth wrapper.
 *
 * The ONLY file that may import `@clerk/nextjs` (client surface). Every other
 * file in the app calls these helpers instead of importing Clerk directly.
 *
 * Phase 1F populates this with a useAuthSession() hook + signOut helper.
 * Until then, this file exports the types only.
 */
export interface ClientAuthSession {
  userId: string | null;
  isSignedIn: boolean;
  email?: string;
}
