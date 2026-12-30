import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { getCategoryRow, listCategoryPage } from "@/lib/categories";
import { readEditId, readPageNumber } from "@/lib/paging";
import { requireAdmin } from "@/lib/session";
import { CategoriesManager } from "./categories-manager";

export const metadata: Metadata = {
  title: "Categories | Metaalvia",
  robots: { index: false },
};

type Props = PageProps<"/Admin/categories">;

export default function CategoriesPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <Categories searchParams={searchParams} />
    </Suspense>
  );
}

async function Categories({ searchParams }: Pick<Props, "searchParams">) {
  await requireAdmin();
  const { page, edit } = await searchParams;
  const [list, linked] = await Promise.all([
    listCategoryPage(readPageNumber(page)),
    getCategoryRow(readEditId(edit)),
  ]);
  return <CategoriesManager key={linked?.id} {...list} linked={linked} />;
}
