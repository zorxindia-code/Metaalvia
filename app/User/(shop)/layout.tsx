import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/user-session";
import { ShopLink, SignOutButton } from "./shop-links";
import styles from "./shop.module.css";

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className={styles.bar}>
        <Link href="/User" className={styles.brand}>
          Metaalvia
        </Link>
        <nav className={styles.links} aria-label="Shop">
          <Suspense>
            <Links />
          </Suspense>
        </nav>
      </header>
      <main className={styles.main}>{children}</main>
    </>
  );
}

async function Links() {
  const user = await getCurrentUser();
  return (
    <>
      <ShopLink href="/User">Products</ShopLink>
      {user ? (
        <>
          <ShopLink href="/User/orders">My orders</ShopLink>
          <SignOutButton />
        </>
      ) : (
        <ShopLink href="/User/login">Sign in</ShopLink>
      )}
    </>
  );
}
