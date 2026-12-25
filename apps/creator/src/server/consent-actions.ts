"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { getDb } from "@swistory/shared/db";
import { outstandingConsent, PRIVACY_VERSION, recordConsent, TERMS_VERSION } from "@swistory/shared/legal";
import { errorCodes, getAccount } from "./gate";
import { goTo } from "./go-to";
import { safeNext } from "./safe-next";

export type ConsentFormState = { error: string } | null;

const ticked = z.literal("on");

export async function acceptConsent(_state: ConsentFormState, form: FormData): Promise<ConsentFormState> {
  const account = await getAccount();
  // Worked out from the account: the form does not choose what is asked of it.
  const outstanding = outstandingConsent(account);
  // It only says which version it showed. One that is not the current one was never read.
  const current = { terms: TERMS_VERSION, privacy: PRIVACY_VERSION };
  if (!outstanding.every((document) => form.get(`${document}Version`) === current[document])) {
    revalidatePath("/consent");
    return { error: "This document has just changed. Please read it again." };
  }
  if (!outstanding.every((document) => ticked.safeParse(form.get(document)).success)) {
    return { error: outstanding.length > 1 ? "Tick both boxes to continue." : "Tick the box to continue." };
  }

  try {
    await recordConsent(getDb(), {
      accountId: account.id,
      termsVersion: TERMS_VERSION,
      privacyVersion: PRIVACY_VERSION,
      userAgent: (await headers()).get("user-agent"),
    });
  } catch (error) {
    // Only the code: Drizzle's message quotes the values of the query.
    console.error("Saving consent failed:", errorCodes(error)[0] ?? "unknown");
    return { error: "We could not save your answer. Try again." };
  }

  goTo(safeNext(form.get("next")));
}
