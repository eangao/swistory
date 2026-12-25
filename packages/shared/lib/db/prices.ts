import type { Db } from "./index";
import { prices } from "./schema";
import type { CreditKind, PriceKind } from "./values";

// The codes are part of the contract. The numbers are not here and never will be: the engineer
// sets them in the database. A new code is a line here, not a migration.

type Placeholder = { kind: PriceKind; creditKind: CreditKind | null; name: string; uses: ("credits" | "amountCentavos")[] };

const cost = (name: string): Placeholder => ({ kind: "cost", creditKind: "picture", name, uses: ["credits"] });
const pack = (name: string): Placeholder => ({
  kind: "pack",
  creditKind: "picture",
  name,
  uses: ["credits", "amountCentavos"],
});

const PLACEHOLDERS = {
  "cost:book:6": cost("A story book of 6 pages"),
  "cost:book:10": cost("A story book of 10 pages"),
  "cost:book:14": cost("A story book of 14 pages"),
  "cost:new_picture": cost("A new picture on one page"),
  "cost:new_cover": cost("A new cover picture"),
  "cost:rewrite": cost("New words on one page"),
  "cost:characters": cost("A new character look, with the book drawn again"),
  "pack:picture:small": pack("Small"),
  "pack:picture:medium": pack("Medium"),
  "pack:picture:large": pack("Large"),
  "allowance:free_book": {
    kind: "allowance",
    creditKind: "picture",
    name: "The free first book",
    uses: ["credits"],
  },
  "cap:free_monthly": {
    kind: "cap",
    creditKind: null,
    name: "The most the free books may cost in a month",
    uses: ["amountCentavos"],
  },
} satisfies Record<string, Placeholder>;

export type PriceCode = keyof typeof PLACEHOLDERS;

export const PRICE_CODES = Object.keys(PLACEHOLDERS) as PriceCode[];

/** Writes a row for every code that has none, with 1 in each number it uses. Existing rows stay as they are. */
export async function seedPlaceholderPrices(db: Db): Promise<void> {
  await db
    .insert(prices)
    .values(
      PRICE_CODES.map((code, index) => {
        const { uses, ...row }: Placeholder = PLACEHOLDERS[code];
        return {
          ...row,
          code,
          sortOrder: index,
          credits: uses.includes("credits") ? 1 : null,
          amountCentavos: uses.includes("amountCentavos") ? 1 : null,
        };
      }),
    )
    .onConflictDoNothing({ target: prices.code });
}
