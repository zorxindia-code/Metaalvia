/** Text someone sent. Postgres can't store the NUL character, so it goes. */
export const clean = (value: unknown) =>
  String(value ?? "").replaceAll("\0", "");
