"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Which dialog of a list is open. `linked` is one the address asks for, such as
 * `?edit=…`. Closing that one takes it out of the address, so the same link works
 * again. Give the list a new key for each link.
 */
export function useOpen<T>(linked: T | null = null) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState<T | null>(linked);

  function close() {
    setOpen(null);
    if (linked) router.replace(pathname, { scroll: false });
  }

  return { open, setOpen, close };
}
