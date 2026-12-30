"use client";

import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { toast } from "sonner";

const newKey = () =>
  [...crypto.getRandomValues(new Uint32Array(4))].join("-");

/** Sends a change to the API, reports it as a toast, and reloads the list. */
export function useSave() {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  // What was sent last, until it's saved. Sending the same again uses the same
  // key, so the server never adds it twice.
  const unsaved = useRef<{ key: string; body?: BodyInit } | null>(null);

  function save(
    request: { url: string; method: string; body?: BodyInit },
    success: string,
    onDone?: (result: { id?: string }) => void,
  ) {
    if (unsaved.current?.body !== request.body || !unsaved.current) {
      unsaved.current = { key: newKey(), body: request.body };
    }
    const headers = { "idempotency-key": unsaved.current.key };
    startTransition(async () => {
      try {
        const response = await fetch(request.url, { ...request, headers });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          toast.error(result.error ?? "Something went wrong. Try again.");
          // Signed out: the refresh sends them to the login page.
          if (response.status === 401) router.refresh();
          return;
        }
        unsaved.current = null;
        toast.success(success);
        onDone?.(result);
        router.refresh();
      } catch {
        toast.error("Couldn't reach the server. Check your connection.");
      }
    });
  }

  return { busy, save };
}
