"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { signOutAction } from "../actions";

export function ShopLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  return (
    <Link href={href} aria-current={pathname === href ? "page" : undefined}>
      {children}
    </Link>
  );
}

export function SignOutButton() {
  return (
    <form
      action={async () => {
        await signOutAction();
        toast.success("Signed out", { id: "auth" });
      }}
    >
      <button>Sign out</button>
    </form>
  );
}
