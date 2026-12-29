import type { Metadata } from "next";
import { io } from "next/cache";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ui from "@/app/_ui/ui.module.css";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/format";
import { getAmounts, VAT_RATE } from "@/lib/vat";
import { getShopProduct } from "@/lib/products";
import { getCurrentUser } from "@/lib/user-session";
import styles from "../../shop.module.css";
import { OrderForm } from "./order-form";

export const metadata: Metadata = { title: "Order | Metaalvia" };

type Props = PageProps<"/User/products/[id]">;

export default function ProductPage({ params }: Props) {
  return (
    <Suspense fallback={<p className={ui.note}>Loading…</p>}>
      <ProductDetail params={params} />
    </Suspense>
  );
}

async function ProductDetail({ params }: Pick<Props, "params">) {
  const { id } = await params;
  await io();
  const product = await getShopProduct(id);
  if (!product) notFound();

  const user = await getCurrentUser();
  // Start from the delivery details of their last order.
  const last =
    user &&
    (await db.order.findFirst({
      where: { userId: user.id },
      orderBy: { number: "desc" },
      select: { phone: true, address: true },
    }));

  return (
    <div className={styles.detail}>
      <div className={styles.photo}>
        <Image
          src={product.imageUrl}
          alt={product.name}
          fill
          preload
          sizes="(max-width: 760px) 100vw, 540px"
        />
      </div>
      <div>
        {product.category && (
          <p className={`${ui.note} mb-1`}>{product.category.name}</p>
        )}
        <h1 className={`${ui.title} wrap-anywhere`}>{product.name}</h1>
        <p className={`${styles.price} mt-2 text-xl`}>
          {formatMoney(getAmounts(product.price, 1, VAT_RATE).total)}{" "}
          <span className={ui.note}>VAT included</span>
        </p>
        <p className={styles.description}>{product.description}</p>
        {product.left > 0 && product.left <= 10 && (
          <p className={`${ui.note} mb-4`}>Only {product.left} left in stock</p>
        )}
        {product.left === 0 ? (
          <p className="font-semibold">Out of stock. Check back soon.</p>
        ) : user ? (
          <OrderForm
            productId={product.id}
            price={product.price}
            max={product.left}
            phone={last?.phone ?? ""}
            address={last?.address ?? ""}
          />
        ) : (
          <Link
            className={ui.primary}
            href={{
              pathname: "/User/login",
              query: { next: `/User/products/${product.id}` },
            }}
          >
            Sign in to order
          </Link>
        )}
      </div>
    </div>
  );
}
