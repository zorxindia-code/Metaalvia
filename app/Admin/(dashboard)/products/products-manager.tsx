"use client";

import Image from "next/image";
import { useState } from "react";
import { Dialog } from "@/app/_ui/dialog";
import { Pager } from "@/app/_ui/pager";
import { SearchBox } from "@/app/_ui/search-box";
import { TableBox } from "@/app/_ui/table-box";
import styles from "@/app/_ui/ui.module.css";
import { useOpen } from "@/app/_ui/use-open";
import { useSave } from "@/app/_ui/use-save";
import { useSearch } from "@/app/_ui/use-search";
import { formatMoney } from "@/lib/format";
import { formatQuantity, UNITS } from "@/lib/production-kinds";
import type { AdminProductRow } from "@/lib/products";

/** What the list can be narrowed to, besides a category. */
const FILTERS = [
  {
    name: "type",
    label: "Type",
    choices: [
      ["", "All types"],
      ["product", "Products to sell"],
      ["material", "Raw materials"],
    ],
  },
  {
    name: "stock",
    label: "Stock",
    choices: [
      ["", "Any stock"],
      ["in", "In stock"],
      ["out", "Out of stock"],
    ],
  },
  {
    name: "shop",
    label: "In the shop",
    choices: [
      ["", "Shown or hidden"],
      ["shown", "Shown in shop"],
      ["hidden", "Hidden in shop"],
    ],
  },
];

type Category = { id: string; name: string };

type Open =
  | { mode: "add" }
  | { mode: "edit" | "delete"; product: AdminProductRow };

export function ProductsManager({
  categories,
  linked,
  ...all
}: {
  rows: AdminProductRow[];
  count: number;
  page: number;
  pages: number;
  categories: Category[];
  /** Open for editing, because the address asks for it. */
  linked: AdminProductRow | null;
}) {
  const { list, text, onPage, box, filters, setFilter, clearFilters } =
    useSearch("products", all);
  const { rows: products, count, page, pages } = list;
  const isFiltered = Object.keys(filters).length > 0;
  const { open, setOpen, close } = useOpen<Open>(
    linked && { mode: "edit", product: linked },
  );

  return (
    <>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Products</h1>
          <p className={styles.note}>
            {count.toLocaleString("en-AE")} {count === 1 ? "product" : "products"}
          </p>
        </div>
        <button
          className={styles.primary}
          onClick={() => setOpen({ mode: "add" })}
        >
          Add product
        </button>
      </div>

      <SearchBox label="Search by product name" {...box} />

      <div className={styles.filters} role="group" aria-label="Filters">
        {[
          ...FILTERS,
          {
            name: "category",
            label: "Category",
            choices: [
              ["", "All categories"],
              ["none", "No category"],
              ...categories.map(({ id, name }) => [id, name]),
            ],
          },
        ].map(({ name, label, choices }) => (
          <select
            key={name}
            aria-label={label}
            value={filters[name] ?? ""}
            onChange={(event) => setFilter(name, event.target.value)}
            className={`${styles.input} ${styles.picker}`}
          >
            {choices.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        ))}
        {isFiltered && (
          <button className={styles.button} onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>

      <div className={`${styles.card} p-2!`}>
        {products.length === 0 && (text || isFiltered) ? (
          <p className={styles.empty}>
            {text ? `Nothing matches “${text}”` : "Nothing matches"}
            {isFiltered && (text ? " with these filters" : " these filters")}.
          </p>
        ) : products.length === 0 ? (
          <p className={styles.empty}>
            No products yet. Users can order the products you add here.
          </p>
        ) : (
          <TableBox
            key={`${page} ${text} ${Object.values(filters)}`}
            label="Products table">
            <thead>
              <tr>
                <th>Photo</th>
                <th>Product</th>
                <th className={styles.number}>Price before VAT</th>
                <th className={styles.number}>Stock</th>
                <th>In the shop</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id}>
                  <td>
                    {product.imageUrl ? (
                      <Image
                        src={product.imageUrl}
                        alt=""
                        width={56}
                        height={56}
                        className="size-14 max-w-none rounded-lg object-cover"
                      />
                    ) : (
                      <span className={styles.note}>No photo</span>
                    )}
                  </td>
                  <td className={styles.name}>
                    <span className="font-semibold">{product.name}</span>
                    <br />
                    <span className={styles.note}>
                      {product.isMaterial
                        ? "Raw material"
                        : (product.category?.name ?? "No category")}
                    </span>
                  </td>
                  <td className={styles.number}>
                    {formatMoney(product.price)}
                  </td>
                  <td
                    className={`${styles.number} ${product.stock < 0 ? styles.danger : ""}`}
                  >
                    {formatQuantity(product.stock, product.unit)}
                  </td>
                  <td>{product.isMaterial
                      ? "Never"
                      : product.available
                        ? "Shown"
                        : "Hidden"}</td>
                  <td>
                    <div className={styles.actions}>
                      <button
                        aria-label={`Edit ${product.name}`}
                        onClick={() => setOpen({ mode: "edit", product })}
                      >
                        Edit
                      </button>
                      <button
                        className={styles.danger}
                        aria-label={`Delete ${product.name}`}
                        onClick={() => setOpen({ mode: "delete", product })}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableBox>
        )}
      </div>

      {products.length > 0 && (
        <Pager page={page} pages={pages} always onPage={onPage} />
      )}

      {open?.mode === "delete" && (
        <DeleteDialog product={open.product} onClose={close} />
      )}
      {(open?.mode === "add" || open?.mode === "edit") && (
        <ProductDialog
          product={open.mode === "edit" ? open.product : undefined}
          categories={categories}
          onClose={close}
        />
      )}
    </>
  );
}

function ProductDialog({
  product,
  categories,
  onClose,
}: {
  product?: AdminProductRow;
  categories: Category[];
  onClose: () => void;
}) {
  const { busy, save } = useSave();
  const [isMaterial, setIsMaterial] = useState(product?.isMaterial ?? false);

  return (
    <Dialog
      label={product ? `Edit ${product.name}` : "Add product"}
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const body = new FormData(event.currentTarget);
          // An empty file input still sends an empty file. Leave it out.
          const image = body.get("image");
          if (image instanceof File && image.size === 0) body.delete("image");
          save(
            product
              ? { url: `/api/products/${product.id}`, method: "PUT", body }
              : { url: "/api/products", method: "POST", body },
            product ? "Changes saved" : "Product added",
            onClose,
          );
        }}
      >
        <div className={styles.fields}>
          <label className={styles.wide}>
            Name
            <input
              name="name"
              required
              maxLength={100}
              defaultValue={product?.name}
              className={styles.input}
              autoFocus
            />
          </label>
          <label>
            Type
            <select
              name="isMaterial"
              value={isMaterial ? "yes" : "no"}
              onChange={(event) => setIsMaterial(event.target.value === "yes")}
              className={`${styles.input} ${styles.picker}`}
            >
              <option value="no">Product to sell</option>
              <option value="yes">Raw material</option>
            </select>
          </label>
          <label>
            Unit (optional)
            <select
              name="unit"
              defaultValue={product?.unit ?? ""}
              className={`${styles.input} ${styles.picker}`}
            >
              <option value="">No unit</option>
              {/* One typed before there was a list. */}
              {product?.unit && !UNITS.some(([unit]) => unit === product.unit) && (
                <option value={product.unit}>{product.unit}</option>
              )}
              {UNITS.map(([unit, label]) => (
                <option key={unit} value={unit}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Category
            <select
              name="categoryId"
              defaultValue={product?.category?.id ?? ""}
              className={`${styles.input} ${styles.picker}`}
            >
              <option value="">No category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {isMaterial
              ? "Selling price (AED, optional)"
              : "Price before VAT (AED)"}
            <input
              name="price"
              type="number"
              required={!isMaterial}
              min={isMaterial ? 0 : 0.01}
              max={999_999_999}
              step="0.01"
              defaultValue={product?.price}
              className={styles.input}
            />
          </label>
          <label className={styles.wide}>
            Description (optional)
            <textarea
              name="description"
              rows={3}
              maxLength={1000}
              defaultValue={product?.description}
              className={styles.input}
            />
          </label>
          <label className={styles.wide}>
            Opening stock (what you had before adding purchases here)
            <input
              name="openingStock"
              type="number"
              required
              min={0}
              max={1_000_000}
              defaultValue={product?.openingStock ?? 0}
              className={styles.input}
            />
          </label>
          {!isMaterial && <label>
            In the shop
            <select
              name="available"
              defaultValue={product?.available === false ? "no" : "yes"}
              className={`${styles.input} ${styles.picker}`}
            >
              <option value="yes">Shown</option>
              <option value="no">Hidden</option>
            </select>
          </label>}
          <label>
            {product?.imageUrl
              ? "New photo (optional, up to 5 MB)"
              : isMaterial
                ? "Photo (optional, up to 5 MB)"
                : "Photo (up to 5 MB)"}
            <input
              name="image"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              required={!product?.imageUrl && !isMaterial}
              className={styles.input}
            />
          </label>
        </div>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.button} onClick={onClose}>
            Cancel
          </button>
          <button className={styles.primary} disabled={busy}>
            {busy ? "Saving…" : product ? "Save changes" : "Add product"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function DeleteDialog({
  product,
  onClose,
}: {
  product: AdminProductRow;
  onClose: () => void;
}) {
  const { busy, save } = useSave();
  return (
    <Dialog label="Delete product?" onClose={onClose}>
      <p className="mt-3 mb-6 wrap-anywhere">
        {product.name} will be deleted, with its photo. Past
        orders and productions stay. You
        can&apos;t undo this.
      </p>
      <div className={styles.dialogActions}>
        <button className={styles.button} onClick={onClose}>
          Cancel
        </button>
        <button
          className={`${styles.button} ${styles.danger}`}
          disabled={busy}
          onClick={() =>
            save(
              { url: `/api/products/${product.id}`, method: "DELETE" },
              "Product deleted",
              onClose,
            )
          }
        >
          {busy ? "Deleting…" : "Delete"}
        </button>
      </div>
    </Dialog>
  );
}
