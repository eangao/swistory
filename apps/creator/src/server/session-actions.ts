"use server";

import { endSession } from "@swistory/shared/auth/end-session";
import { getAccount } from "./gate";
import { goTo } from "./go-to";

export async function signOut(): Promise<never> {
  await getAccount();
  await endSession();
  goTo("/");
}
