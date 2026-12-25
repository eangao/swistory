import { boolean, index, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { accounts } from "./accounts";
import { books } from "./books";
import { id, time, times } from "./columns";

/**
 * A device a grown-up linked to read Our books. It says nothing about who uses the device. The
 * code and the token are kept only as hashes.
 */
export const deviceLinks = pgTable(
  "device_links",
  {
    id: id(),
    accountId: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    codeHash: text(),
    codeExpiresAt: time(),
    tokenHash: text().unique("device_links_token_hash_unique"),
    label: text().notNull(),
    linkedAt: time(),
    lastSeenAt: time(),
    revokedAt: time(),
    ...times(),
  },
  (t) => [
    index("device_links_account_id_index").on(t.accountId),
    // Not unique: a short code may come round again once the old one has expired.
    index("device_links_code_hash_index").on(t.codeHash),
  ],
).enableRLS();

/** A book's private link. The token is kept only as a hash. */
export const privateLinks = pgTable("private_links", {
  id: id(),
  bookId: uuid()
    .notNull()
    .unique("private_links_book_id_unique")
    .references(() => books.id, { onDelete: "cascade" }),
  tokenHash: text().notNull().unique("private_links_token_hash_unique"),
  enabled: boolean().notNull().default(true),
  switchedOffAt: time(),
  ...times(),
}).enableRLS();
