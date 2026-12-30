"use client";

import { useSyncExternalStore } from "react";
import type { BillDraft } from "@/lib/assistant-kinds";

// The bill that was just read. Both the assistant and the new-purchase page can
// read one, and the page shows it. Reloading the page forgets it.

export type OpenDraft = BillDraft & { key: number };

let draft: OpenDraft | null = null;
let nextKey = 1;
const listeners = new Set<() => void>();

export function setDraft(next: BillDraft | null) {
  draft = next && { ...next, key: nextKey++ };
  listeners.forEach((listener) => listener());
}

/** Fills in the supplier, and keeps what was already changed in the form. */
export function setDraftSupplier(supplierId: string) {
  draft = draft && { ...draft, supplierId };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const useDraft = () =>
  useSyncExternalStore(
    subscribe,
    () => draft,
    () => null,
  );

/** Sends a file to be read. Throws an error whose message can be shown. */
export async function readBillFile(file: File): Promise<BillDraft> {
  const body = new FormData();
  body.set("bill", file);
  return (await send("/api/assistant/bill", { body })).draft;
}

export async function send(url: string, request: RequestInit) {
  let response: Response;
  try {
    response = await fetch(url, { method: "POST", ...request });
  } catch (error) {
    if (request.signal?.aborted) throw error;
    throw new Error("Couldn't reach the server. Check your connection.");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error ?? "Something went wrong. Try again.");
  }
  return result;
}
