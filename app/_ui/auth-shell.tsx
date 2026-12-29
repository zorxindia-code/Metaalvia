"use client";

import { MotionConfig } from "motion/react";
import type { ComponentProps, ReactNode } from "react";
import styles from "./auth.module.css";
import { HexField } from "./hex-field";

/** The two-part sign-in page: animated field on one side, form on the other. */
export function AuthShell({
  codeStep = false,
  lit = 0,
  alertAt = 0,
  children,
}: Partial<Pick<ComponentProps<typeof HexField>, "codeStep" | "lit" | "alertAt">> & {
  children?: ReactNode;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <main className={styles.shell}>
        <div className={styles.field}>
          <HexField
            className={styles.canvas}
            codeStep={codeStep}
            lit={lit}
            alertAt={alertAt}
          />
          <p className={styles.wordmark}>Metaalvia</p>
        </div>
        <div className={styles.panel}>{children}</div>
      </main>
    </MotionConfig>
  );
}
