import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthShell } from "@/app/_ui/auth-shell";
import { readNextPath } from "@/lib/next-path";
import { getCurrentUser } from "@/lib/user-session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in | Metaalvia",
};

type Props = PageProps<"/User/login">;

export default function Page({ searchParams }: Props) {
  return (
    <Suspense fallback={<AuthShell />}>
      <Gate searchParams={searchParams} />
    </Suspense>
  );
}

async function Gate({ searchParams }: Pick<Props, "searchParams">) {
  const next = readNextPath((await searchParams).next);
  if (await getCurrentUser()) redirect(next);
  return <LoginForm next={next} />;
}
