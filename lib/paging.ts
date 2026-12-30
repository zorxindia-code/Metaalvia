/** Rows on one page of any list. */
const PAGE_SIZE = 10;

/** Works out which rows to load. A page past the end becomes the last page. */
export function getPage(requestedPage: number, count: number) {
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const page = Math.min(Math.max(1, requestedPage), pages);
  return { page, pages, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE };
}

/** Reads `?edit=…`, the id of the row to open. */
export const readEditId = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : "";

/** Reads `?page=2`. Anything else is page 1. */
export const readPageNumber = (value: string | string[] | undefined) =>
  Number.parseInt(String(value), 10) || 1;
