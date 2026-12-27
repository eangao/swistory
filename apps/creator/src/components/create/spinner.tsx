import { LoaderCircle } from "lucide-react";

/** Something is being worked on. Only for the eye: the words beside it, or a status, say what. */
export function Spinner() {
  return <LoaderCircle aria-hidden="true" className="size-5 shrink-0 animate-spin motion-reduce:animate-none" />;
}
