"use client";

import { type ReactNode, useEffect, useRef } from "react";
import styles from "@/app/_ui/ui.module.css";

const ID = "admin-menu";

/**
 * The links and account. On a phone they open from the side with the menu button,
 * and a tap beside them or Escape closes them. On wider screens they always show.
 */
export function Menu({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  // Turning a phone can make the screen wide enough for the sidebar. An open menu
  // would float above it. The width is the one in ui.module.css.
  useEffect(() => {
    const phone = matchMedia("(max-width: 800px)");
    const close = () => ref.current?.hidePopover();
    phone.addEventListener("change", close);
    return () => phone.removeEventListener("change", close);
  }, []);

  return (
    <div
      ref={ref}
      id={ID}
      popover="auto"
      className={styles.menu}
      onClick={(event) => {
        // The layout stays when the page changes, so the menu would too.
        if ((event.target as Element).closest("a")) ref.current?.hidePopover();
      }}
    >
      <div className={styles.menuHead}>
        <p className={styles.brand}>Metaalvia</p>
        <button
          type="button"
          className={styles.menuButton}
          aria-label="Close menu"
          popoverTarget={ID}
          popoverTargetAction="hide"
        >
          <Icon path="M6 6l12 12M18 6 6 18" />
        </button>
      </div>
      {children}
    </div>
  );
}

export function MenuButton() {
  return (
    <button
      type="button"
      className={styles.menuButton}
      aria-label="Open menu"
      popoverTarget={ID}
    >
      <Icon path="M4 7h16M4 12h16M4 17h16" />
    </button>
  );
}

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
