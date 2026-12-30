import { redirect } from "next/navigation";

// The shop is built separately, so the home page is the admin side.
export default function Home() {
  redirect("/Admin");
}
