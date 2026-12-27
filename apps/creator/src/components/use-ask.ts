import { unstable_rethrow } from "next/navigation";
import { useTransition } from "react";

/**
 * Calls a server action whose answer may take long. Gives `lost` when no answer comes back, and null
 * when the action redirects: the page is then on its way out, and the caller leaves things as they are.
 *
 * The call is not awaited inside a transition. React holds every other transition until that one
 * ends, and Next's navigation is one, so each link would be stuck until the answer.
 */
export function useAsk(): <T>(call: () => Promise<T>, lost: T) => Promise<T | null> {
  const [, startTransition] = useTransition();

  return async (call, lost) => {
    try {
      return await call();
    } catch (error) {
      try {
        // A redirect arrives as an error. Anything else is an answer that never came.
        unstable_rethrow(error);
      } catch (redirect) {
        // Next catches it where the page is drawn. Once the page was left, nothing happens.
        startTransition(() => {
          throw redirect;
        });
        return null;
      }
      return lost;
    }
  };
}
