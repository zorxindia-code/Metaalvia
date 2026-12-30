import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { listCategories } from "@/lib/categories";
import { readEditId, readPageNumber } from "@/lib/paging";
import { getAdminProduct, listProductPage } from "@/lib/products";
import { requireAdmin } from "@/lib/session";
import { ProductsManager } from "./products-manager";

export const metadata: Metadata = {
  title: "Products | Metaalvia",
  robots: { index: false },
};

type Props = PageProps<"/Admin/products">;

export default function ProductsPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <Products searchParams={searchParams} />
    </Suspense>
  );
}

async function Products({ searchParams }: Pick<Props, "searchParams">) {
  await requireAdmin();
  const { page, edit } = await searchParams;
  const [list, categories, linked] = await Promise.all([
    listProductPage(readPageNumber(page)),
    listCategories(),
    getAdminProduct(readEditId(edit)),
  ]);
  return (
    <ProductsManager
      key={linked?.id}
      {...list}
      categories={categories}
      linked={linked}
    />
  );
}
