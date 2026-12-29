import { redirect } from "next/navigation";

// The shop is the home page.
export default function Home() {
  redirect("/User");
}
