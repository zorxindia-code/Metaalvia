/**
 * Text someone sent. Postgres can't store the NUL character, so it goes. Files
 * and nested fields aren't text, and some can't even be turned into it.
 */
export const clean = (value: unknown) =>
  typeof value === "object" ? "" : String(value ?? "").replaceAll("\0", "");
