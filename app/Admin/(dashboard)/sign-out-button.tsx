"use client";

import { toast } from "sonner";
import styles from "@/app/_ui/ui.module.css";
import { logoutAction } from "../actions";

export function SignOutButton() {
  return (
    <form
      action={async () => {
        await logoutAction();
        toast.success("Signed out", { id: "auth" });
      }}
    >
      <button className={styles.signOut}>
        Sign out
      </button>
    </form>
  );
}
