import type { Metadata } from "next";
import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
import { CreateScreen } from "@/components/create/create-screen";
import { CreatorShell } from "@/components/creator-shell";
import type { OpenDraft } from "@/lib/create-state";
import { readBookCosts } from "@/server/book-costs";
import { openDraft } from "@/server/drafts";
import { requireAccount } from "@/server/gate";
import { goTo } from "@/server/go-to";
import { readStylePictures } from "@/server/style-pictures";

export const metadata: Metadata = { title: "Make a new story" };

/** Its actions run under this too: a safety check and a plan, both slow ones, with room to spare. */
export const maxDuration = 180;

export default async function CreatePage({ searchParams }: { searchParams: Promise<{ book?: string | string[] }> }) {
  const account = await requireAccount();
  const { book } = await searchParams;

  let draft: OpenDraft | null = null;
  // An address that names several books names none.
  if (typeof book === "string") {
    const opened = await openDraft(account, book);
    if ("goTo" in opened) goTo(opened.goTo);
    draft = opened.draft;
  }

  const { jesusDepiction } = accountSettingsSchema.parse(account.settings);

  return (
    <CreatorShell account={account} step="idea">
      {/* No key from the address: a save draws this page again with the draft's own, and a new key
          would throw away what is being typed. */}
      <CreateScreen
        draft={draft}
        costs={await readBookCosts()}
        jesus={jesusDepiction ?? "face"}
        stylePictures={await readStylePictures()}
      />
    </CreatorShell>
  );
}
