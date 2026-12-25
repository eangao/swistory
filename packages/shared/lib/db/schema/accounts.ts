import { sql } from "drizzle-orm";
import { authUsers } from "drizzle-orm/supabase";
import { integer, jsonb, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { consentDocument, type ConsentDocument } from "../values";
import { fixed, id, oneOf, rule, time, times } from "./columns";

/** A grown-up who signed in. The id is the Supabase Auth user's id; there are no child accounts. */
export const accounts = pgTable(
  "accounts",
  {
    // authUsers is Supabase's own table. It is referenced, never exported from the index, so
    // drizzle-kit writes the foreign key and no `create table` for it.
    id: uuid()
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    email: text().notNull(),
    displayName: text(),
    // Written only together with a ledger row (item 13).
    pictureCredits: integer().notNull().default(0),
    videoCredits: integer().notNull().default(0),
    // Read through accountSettingsSchema, which fills in every default.
    settings: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    termsVersion: text(),
    termsAcceptedAt: time(),
    privacyVersion: text(),
    privacyAcceptedAt: time(),
    ...times(),
  },
  (t) => [
    rule("accounts_picture_credits_check", sql`${t.pictureCredits} >= 0`),
    rule("accounts_video_credits_check", sql`${t.videoCredits} >= 0`),
    rule("accounts_terms_check", sql`(${t.termsVersion} is null) = (${t.termsAcceptedAt} is null)`),
    rule("accounts_privacy_check", sql`(${t.privacyVersion} is null) = (${t.privacyAcceptedAt} is null)`),
  ],
).enableRLS();

/** One acceptance of the terms or the privacy notice. Never changed. */
export const consentEvents = pgTable(
  "consent_events",
  {
    id: id(),
    accountId: uuid()
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    document: fixed<ConsentDocument>().notNull(),
    version: text().notNull(),
    acceptedAt: time().notNull().defaultNow(),
    userAgent: text(),
    ...times(),
  },
  (t) => [
    unique("consent_events_account_id_document_version_unique").on(t.accountId, t.document, t.version),
    oneOf("consent_events_document_check", t.document, consentDocument),
  ],
).enableRLS();
