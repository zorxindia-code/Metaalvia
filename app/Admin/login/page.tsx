import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getPendingLogin } from "@/lib/admin-auth";
import { getCurrentAdmin } from "@/lib/session";
import { LoginScreen } from "./login-screen";
import styles from "@/app/_ui/auth.module.css";

export const metadata: Metadata = {
  title: "Admin sign in | Metaalvia",
  robots: { index: false },
};

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginPlaceholder />}>
      <LoginGate />
    </Suspense>
  );
}

async function LoginGate() {
  if (await getCurrentAdmin()) redirect("/Admin");
  return <LoginScreen pending={await getPendingLogin()} />;
}

function LoginPlaceholder() {
  return (
    <main className={styles.shell} aria-busy="true">
      <div className={styles.field}>
        <p className={styles.wordmark}>Metaalvia</p>
      </div>
      <div className={styles.panel} />
    </main>
  );
}
