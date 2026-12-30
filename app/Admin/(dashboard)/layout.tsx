import { connection } from "next/server";
import { Suspense } from "react";
import { isAssistantOn } from "@/lib/assistant";
import { hasClaude } from "@/lib/claude";
import { requireAdmin } from "@/lib/session";
import styles from "@/app/_ui/ui.module.css";
import { Assistant } from "./_assistant/assistant";
import { Menu, MenuButton } from "./menu";
import { NavLinks } from "./nav-links";
import { SignOutButton } from "./sign-out-button";

export default function DashboardLayout({ children }: LayoutProps<"/Admin">) {
  return (
    <div className={styles.frame}>
      <aside className={styles.sidebar}>
        <MenuButton />
        <p className={styles.brand}>Metaalvia</p>
        <Menu>
          <NavLinks />
          <div className={styles.account}>
            <Suspense>
              <Account />
            </Suspense>
            <SignOutButton />
          </div>
        </Menu>
        {/* Outside the menu, so it stays when that closes. */}
        <Suspense>
          <AssistantForKey />
        </Suspense>
      </aside>
      <main className={styles.content}>{children}</main>
    </div>
  );
}

// Read for every visit: at build time, .env may not have these yet.
async function AssistantForKey() {
  await connection();
  if (!isAssistantOn()) return null;
  return <Assistant hasAi={hasClaude()} />;
}

// Each page checks the session itself; a layout alone doesn't protect them.
async function Account() {
  const admin = await requireAdmin();
  return (
    <>
      <p className={styles.accountName}>{admin.name}</p>
      <p className={styles.accountEmail}>{admin.email}</p>
    </>
  );
}
