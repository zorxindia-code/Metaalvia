"use client";

import { Dialog } from "@/app/_ui/dialog";
import { Pager } from "@/app/_ui/pager";
import { SearchBox } from "@/app/_ui/search-box";
import { TableBox } from "@/app/_ui/table-box";
import styles from "@/app/_ui/ui.module.css";
import { useOpen } from "@/app/_ui/use-open";
import { useSave } from "@/app/_ui/use-save";
import { useSearch } from "@/app/_ui/use-search";
import type { CategoryRow } from "@/lib/categories";

type Open =
  | { mode: "add" }
  | { mode: "edit" | "delete"; category: CategoryRow };

export function CategoriesManager({
  linked,
  ...all
}: {
  rows: CategoryRow[];
  count: number;
  page: number;
  pages: number;
  /** Open for editing, because the address asks for it. */
  linked: CategoryRow | null;
}) {
  const { list, text, onPage, box } = useSearch("categories", all);
  const { rows: categories, count, page, pages } = list;
  const { open, setOpen, close } = useOpen<Open>(
    linked && { mode: "edit", category: linked },
  );

  return (
    <>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Categories</h1>
          <p className={styles.note}>
            {count.toLocaleString("en-AE")}{" "}
            {count === 1 ? "category" : "categories"}
          </p>
        </div>
        <button
          className={styles.primary}
          onClick={() => setOpen({ mode: "add" })}
        >
          Add category
        </button>
      </div>

      <SearchBox label="Search by category name" {...box} />

      <div className={`${styles.card} p-2!`}>
        {categories.length === 0 && text ? (
          <p className={styles.empty}>Nothing matches “{text}”.</p>
        ) : categories.length === 0 ? (
          <p className={styles.empty}>
            No categories yet. Add one, then choose it when you add or edit a
            product.
          </p>
        ) : (
          <TableBox key={`${page} ${text}`} label="Categories table">
            <thead>
              <tr>
                <th>Category</th>
                <th className={styles.number}>Products</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => (
                <tr key={category.id}>
                  <td className={`${styles.name} font-semibold`}>
                    {category.name}
                  </td>
                  <td className={styles.number}>{category.productCount}</td>
                  <td>
                    <div className={styles.actions}>
                      <button
                        aria-label={`Edit ${category.name}`}
                        onClick={() => setOpen({ mode: "edit", category })}
                      >
                        Edit
                      </button>
                      <button
                        className={styles.danger}
                        aria-label={`Delete ${category.name}`}
                        onClick={() => setOpen({ mode: "delete", category })}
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

      {categories.length > 0 && (
        <Pager page={page} pages={pages} always onPage={onPage} />
      )}

      {open?.mode === "delete" && (
        <DeleteDialog category={open.category} onClose={close} />
      )}
      {(open?.mode === "add" || open?.mode === "edit") && (
        <CategoryDialog
          category={open.mode === "edit" ? open.category : undefined}
          onClose={close}
        />
      )}
    </>
  );
}

function CategoryDialog({
  category,
  onClose,
}: {
  category?: CategoryRow;
  onClose: () => void;
}) {
  const { busy, save } = useSave();
  return (
    <Dialog
      label={category ? "Edit category" : "Add category"}
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const body = JSON.stringify(
            Object.fromEntries(new FormData(event.currentTarget)),
          );
          save(
            category
              ? { url: `/api/categories/${category.id}`, method: "PUT", body }
              : { url: "/api/categories", method: "POST", body },
            category ? "Changes saved" : "Category added",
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
              maxLength={50}
              defaultValue={category?.name}
              className={styles.input}
              autoFocus
            />
          </label>
        </div>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.button} onClick={onClose}>
            Cancel
          </button>
          <button className={styles.primary} disabled={busy}>
            {busy ? "Saving…" : category ? "Save changes" : "Add category"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function DeleteDialog({
  category,
  onClose,
}: {
  category: CategoryRow;
  onClose: () => void;
}) {
  const { busy, save } = useSave();
  return (
    <Dialog label="Delete category?" onClose={onClose}>
      <p className="mt-3 mb-6 wrap-anywhere">
        {category.name} will be deleted. Its products stay in the shop, without
        a category. You can&apos;t undo this.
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
              { url: `/api/categories/${category.id}`, method: "DELETE" },
              "Category deleted",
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
