import { answerDownload } from "@/server/downloads";
import { requireAccount } from "@/server/gate";

/** A whole book's PDF fetches every picture from the file store, one at a time, and draws each anew. */
export const maxDuration = 120;

export async function GET(request: Request, { params }: { params: Promise<{ bookId: string }> }) {
  const account = await requireAccount();
  return answerDownload(account.id, (await params).bookId, new URL(request.url).searchParams);
}
