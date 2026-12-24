import { createHash } from "node:crypto";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** Text with every address taken out. Postgres also refuses a null character, so that goes too. */
export const withoutAddresses = (text: string) =>
  text.replace(/\bhttps?:\/\/\S+|\bdata:[\w.+-]+\/[\w.+-]+\S*/gi, "[address]").replaceAll("\u0000", "");

/** What may be kept in a `provider_calls` row: no file bytes, no `url`, no address inside a text. */
export function forTheRecord(value: unknown): unknown {
  if (typeof value === "string") return withoutAddresses(value);
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return "[bytes]";
  if (Array.isArray(value)) return value.map(forTheRecord);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([name]) => name !== "url")
      .map(([name, each]) => [name, forTheRecord(each)]),
  );
}

/** The same input gives the same text: names in order, and an address without its signature. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((name) => {
        const each = value[name];
        return [name, name === "url" && typeof each === "string" ? each.split("?")[0] : canonical(each)];
      }),
  );
}

export const hashInput = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex");
