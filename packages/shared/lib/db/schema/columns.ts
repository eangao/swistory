import { sql, type SQL } from "drizzle-orm";
import { check, text, timestamp, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";

// What the tables share. `sql` is used here and in the schema files only to write constraints;
// every query goes through Drizzle's builder.

export const id = () => uuid().primaryKey().defaultRandom();

export const time = () => timestamp({ withTimezone: true });

export const times = () => ({
  createdAt: time().notNull().defaultNow(),
  updatedAt: time()
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/** A text column that holds one of a fixed list. Pair it with `oneOf` in the table's constraints. */
export const fixed = <T extends string>() => text().$type<T>();

/** The check for a `fixed` column, made from the same list the code uses. A null passes. */
export function oneOf(name: string, column: AnyPgColumn, list: { options: readonly string[] }) {
  const values = list.options.map((value) => `'${value}'`).join(", ");
  return check(name, sql`${column} in (${sql.raw(values)})`);
}

type FileColumns = { key: AnyPgColumn; mimeType: AnyPgColumn; width: AnyPgColumn; height: AnyPgColumn };

/** A file is a key with its type, and a width with its height when it is a picture. No file, all null. */
export function wholeFile(name: string, { key, mimeType, width, height }: FileColumns) {
  return check(
    name,
    sql`(${key} is null) = (${mimeType} is null) and (${width} is null) = (${height} is null) and (${key} is not null or ${width} is null)`,
  );
}

/** A picture cannot be `ready` with no file. */
export function readyHasFile(name: string, state: AnyPgColumn, key: AnyPgColumn) {
  return check(name, sql`${state} <> 'ready' or ${key} is not null`);
}

/** What a child may see has a ready picture under it. */
export function approvedIsReady(name: string, approvedAt: AnyPgColumn, state: AnyPgColumn) {
  return check(name, sql`${approvedAt} is null or ${state} = 'ready'`);
}

export const rule = (name: string, condition: SQL) => check(name, condition);
