"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

/** How long to wait after the last key before asking the server. */
const PAUSE = 300;
/** How long the server may take before giving up. */
const TIME_LIMIT = 10_000;

type List = { rows: unknown[]; page: number; pages: number };

/**
 * Searches a list on the server while someone types. `all` is the list the page
 * loaded, shown while the box is empty. Each new key cancels the wait and the
 * request before it, so an old answer can never replace a newer one. A list with
 * filters is asked for in the same way when one of them is chosen.
 */
export function useSearch<T extends List>(name: string, all: T) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [found, setFound] = useState<T | null>(null);
  // The last search that was answered, or failed.
  const [settled, setSettled] = useState("");

  const text = value.trim();
  const chosen = new URLSearchParams(filters).toString();
  const isNarrowed = text !== "" || chosen !== "";
  const current = `${page} ${chosen} ${text}`;
  // New rows after every save, which is when the results need refreshing too.
  const { rows } = all;

  useEffect(() => {
    if (!isNarrowed) return;
    const typing = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const query = new URLSearchParams(chosen);
        query.set("q", text);
        query.set("page", String(page));
        const response = await fetch(`/api/search/${name}?${query}`, {
          signal: AbortSignal.any([
            typing.signal,
            AbortSignal.timeout(TIME_LIMIT),
          ]),
        });
        // Signed out: the refresh sends them to the login page.
        if (response.status === 401) router.refresh();
        if (!response.ok) throw new Error();
        const result: T = await response.json();
        if (typing.signal.aborted) return;
        setFound(result);
      } catch {
        if (typing.signal.aborted) return;
        toast.error("The search didn't work. Try again.");
      }
      setSettled(current);
    }, PAUSE);
    return () => {
      clearTimeout(timer);
      typing.abort();
    };
  }, [name, text, chosen, isNarrowed, page, current, rows, router]);

  function change(nextValue: string, nextFilters: Record<string, string>) {
    setValue(nextValue);
    setFilters(nextFilters);
    setPage(1);
    if (!nextValue.trim() && Object.keys(nextFilters).length === 0) {
      setFound(null);
      setSettled("");
    }
  }

  return {
    list: isNarrowed && found ? found : all,
    /** What the shown rows were searched for. Empty when it's the whole list. */
    text: found ? text : "",
    /** Give it to the pager while searching. */
    onPage: isNarrowed && found ? setPage : undefined,
    /** The filters in use, by name. */
    filters,
    /** Chooses one filter. An empty value turns it off. */
    setFilter(filter: string, next: string) {
      const others = { ...filters };
      delete others[filter];
      change(value, next ? { ...others, [filter]: next } : others);
    },
    clearFilters: () => change(value, {}),
    box: {
      value,
      busy: isNarrowed && settled !== current,
      onChange: (next: string) => change(next, filters),
    },
  };
}
