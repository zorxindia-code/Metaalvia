import type { Metadata } from "next";
import { io } from "next/cache";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import ui from "@/app/_ui/ui.module.css";
import { formatMoney } from "@/lib/format";
import { getAmounts, VAT_RATE } from "@/lib/vat";
import { listShopCategories } from "@/lib/categories";
import { listShopProducts } from "@/lib/products";
import styles from "./shop.module.css";

export const metadata: Metadata = { title: "Products | Metaalvia" };

type Props = PageProps<"/User">;

export default function ShopPage({ searchParams }: Props) {
  return (
    <>
      <h1 className={`${ui.title} mb-6`}>Products</h1>
      <Suspense fallback={<p className={ui.note}>Loading…</p>}>
        <Products searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Products({ searchParams }: Pick<Props, "searchParams">) {
  await io(); // Always show the current products, not the ones at build time.
  const { category } = await searchParams;
  const categories = await listShopCategories();
  // An unknown category, such as an old link to a deleted one, shows everything.
  const chosen = categories.find(({ id }) => id === category)?.id;
  const products = await listShopProducts(chosen);
  if (products.length === 0) {
    return <p className={ui.empty}>Nothing to order yet. Check back soon.</p>;
  }
  return (
    <>
      {categories.length > 0 && (
        <nav className={styles.filters} aria-label="Categories">
          <Link href="/User" aria-current={chosen ? undefined : "true"}>
            All
          </Link>
          {categories.map(({ id, name }) => (
            <Link
              key={id}
              href={{ pathname: "/User", query: { category: id } }}
              aria-current={id === chosen ? "true" : undefined}
            >
              {name}
            </Link>
          ))}
        </nav>
      )}
      <ul className={styles.grid}>
        {products.map((product) => (
          <li key={product.id}>
            <Link href={`/User/products/${product.id}`} className={styles.product}>
              <div className={styles.photo}>
                <Image
                  src={product.imageUrl}
                  alt=""
                  fill
                  sizes="(max-width: 560px) 100vw, (max-width: 1000px) 45vw, 280px"
                />
              </div>
              <p className={styles.productName}>{product.name}</p>
              <p className={styles.price}>
                {formatMoney(getAmounts(product.price, 1, VAT_RATE).total)}
              </p>
              {product.left === 0 && <p className={ui.note}>Out of stock</p>}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
