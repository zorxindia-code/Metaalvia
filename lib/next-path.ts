/** Where to go after signing in. Only our own user pages, never another site. */
export function readNextPath(value: unknown) {
  return typeof value === "string" && /^\/User(\/[\w-]+)*$/.test(value)
    ? value
    : "/User";
}
