"use client";

import { useEffect } from "react";
import ui from "@/app/_ui/ui.module.css";

function print(fileName: string) {
  // Browsers name the PDF after the page.
  const title = document.title;
  document.title = fileName;
  window.addEventListener(
    "afterprint",
    () => {
      document.title = title;
    },
    { once: true },
  );
  window.print();
}

/**
 * Opens the browser's print window, where the bill can also be saved as a PDF.
 * With `?now` in the address, which "Save and print" adds, it opens by itself.
 */
export function PrintButton({ fileName }: { fileName: string }) {
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("now")) return;
    // Only once: not again on a reload or when coming back to the page.
    window.history.replaceState(null, "", window.location.pathname);
    document.fonts.ready.then(() => print(fileName));
  }, [fileName]);

  return (
    <button className={ui.primary} onClick={() => print(fileName)}>
      Print or save PDF
    </button>
  );
}
