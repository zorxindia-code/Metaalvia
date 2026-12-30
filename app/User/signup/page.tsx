import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthShell } from "@/app/_ui/auth-shell";
import { readNextPath } from "@/lib/next-path";
import { getPendingSignup } from "@/lib/user-auth";import { getCurrentUser } from "@/lib/user-session";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = {
  title: "Create account | Metaalvia",
};

type Props = PageProps<"/User/signup">;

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
  return <SignupForm next={next} pending={await getPendingSignup()} />;
}
