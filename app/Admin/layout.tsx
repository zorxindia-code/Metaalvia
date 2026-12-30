import { Bricolage_Grotesque } from "next/font/google";
import theme from "@/app/_ui/theme.module.css";

const display = Bricolage_Grotesque({
  variable: "--font-display",
  subsets: ["latin"],
});

export default function AdminLayout({ children }: LayoutProps<"/Admin">) {
  return <div className={`${display.variable} ${theme.theme}`}>{children}</div>;
}
