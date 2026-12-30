"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import ui from "@/app/_ui/ui.module.css";
import { useSave } from "@/app/_ui/use-save";
import {
  FIRST_STEPS,
  formatQuantity,
  type MakeOption,
  MAX_MATERIALS,
  MAX_STEPS,
  type Recipe,
} from "@/lib/production-kinds";
import styles from "./production.module.css";

const PATH = "/Admin/production";
const picker = `${ui.input} ${ui.picker}`;

type Material = { key: number; productId: string; quantity: string };
type Step = { key: number; name: string };

/** What to make, from which raw materials, in which steps. */
export function ProductionForm({
  today,
  options,
  recipes,
  lastSteps = FIRST_STEPS,
}: {
  today: string;
  options: MakeOption[];
  /** How each product was made the last time, by product ID. */
  recipes: Record<string, Recipe>;
  lastSteps?: string[];
}) {
  const router = useRouter();
  const { busy, save } = useSave();
  const nextKey = useRef(1000);
  const newKey = () => nextKey.current++;
  const toSteps = (names: string[]) =>
    names.map((name, key) => ({ key, name }));

  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  // Null follows the last time this product was made, for this quantity.
  const [typed, setTyped] = useState<Material[] | null>(null);
  const [steps, setSteps] = useState<Step[]>(toSteps(lastSteps));

  const recipe = recipes[productId];
  const materials =
    typed ??
    (recipe?.materials.length
      ? recipe.materials.map((line, key) => ({
          key,
          productId: line.productId,
          quantity: String(
            Math.max(
              1,
              Math.ceil((line.quantity * Number(quantity)) / recipe.quantity),
            ),
          ),
        }))
      : [{ key: 0, productId: "", quantity: "1" }]);

  const find = (id: string) => options.find((option) => option.id === id);
  const products = options.filter((option) => !option.isMaterial);
  const hasMaterials = options.some((option) => option.isMaterial);
  // Something you make can also go into something else, so those come last.
  const usable = [...options]
    .sort((a, b) => Number(b.isMaterial) - Number(a.isMaterial))
    .filter((option) => option.id !== productId);

  const changeMaterial = (key: number, values: Partial<Material>) =>
    setTyped(
      materials.map((line) =>
        line.key === key ? { ...line, ...values } : line,
      ),
    );
  const getWanted = (id: string) =>
    materials
      .filter((line) => line.productId === id)
      .reduce((sum, line) => sum + Number(line.quantity), 0);

  function chooseProduct(id: string) {
    setProductId(id);
    setTyped(null);
    setSteps(toSteps(recipes[id]?.steps ?? lastSteps));
  }

  return (
    <>
      <Link className={ui.textLink} href={PATH}>
        All production
      </Link>
      <h1 className={`${ui.title} mt-2 mb-4`}>Start production</h1>

      {!hasMaterials && (
        <p className={`${ui.card} mb-4`}>
          You have no raw materials yet.{" "}
          <Link className={ui.textLink} href="/Admin/products">
            Add them in Products
          </Link>{" "}
          with the type “Raw material”, then enter their purchase.
        </p>
      )}

      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          const fields = Object.fromEntries(new FormData(event.currentTarget));
          save(
            {
              url: "/api/productions",
              method: "POST",
              body: JSON.stringify({
                date: fields.date,
                note: fields.note,
                productId,
                quantity,
                materials: materials.map((line) => ({
                  productId: line.productId,
                  quantity: line.quantity,
                })),
                steps: steps.map((step) => step.name),
              }),
            },
            "Production started",
            ({ id }) => {
              // Next.js keeps this page around for the next visit.
              chooseProduct("");
              setQuantity("1");
              router.push(id ? `${PATH}/${id}` : PATH);
            },
          );
        }}
      >
        <section className={ui.card} aria-label="Product">
          <h2 className={ui.cardTitle}>What are you making?</h2>
          <div className={styles.head}>
            <label>
              Product
              <select
                required
                value={productId}
                onChange={(event) => chooseProduct(event.target.value)}
                className={picker}
              >
                <option value="" disabled>
                  Choose a product
                </option>
                {products.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              How many
              <input
                type="number"
                required
                min={1}
                max={1_000_000}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                className={ui.input}
              />
            </label>
            <label>
              Start date
              <input
                name="date"
                type="date"
                required
                max={today}
                defaultValue={today}
                className={ui.input}
              />
            </label>
          </div>
          {recipe && (
            <p className={`${ui.note} mt-3`}>
              Filled in from the last time you made this. Change anything that
              is different now.
            </p>
          )}
        </section>

        <section className={ui.card} aria-label="Raw materials">
          <h2 className={ui.cardTitle}>Raw materials</h2>
          <ol className={styles.lines}>
            {materials.map((line, index) => {
              const material = find(line.productId);
              const isShort =
                material && getWanted(line.productId) > material.stock;
              return (
                <li key={line.key}>
                  <div className={styles.line}>
                    <select
                      required
                      aria-label={`Raw material ${index + 1}`}
                      value={line.productId}
                      onChange={(event) =>
                        changeMaterial(line.key, {
                          productId: event.target.value,
                        })
                      }
                      className={picker}
                    >
                      <option value="" disabled>
                        Choose a raw material
                      </option>
                      {usable.map(({ id, name, stock, unit }) => (
                        <option key={id} value={id}>
                          {name} ({formatQuantity(stock, unit)} in stock)
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      required
                      min={1}
                      max={1_000_000}
                      aria-label={`Quantity of raw material ${index + 1}`}
                      value={line.quantity}
                      onChange={(event) =>
                        changeMaterial(line.key, {
                          quantity: event.target.value,
                        })
                      }
                      className={ui.input}
                    />
                    <span className={styles.unit}>{material?.unit}</span>
                    <Remove
                      label={`Remove raw material ${index + 1}`}
                      disabled={materials.length === 1}
                      onClick={() =>
                        setTyped(
                          materials.filter(({ key }) => key !== line.key),
                        )
                      }
                    />
                  </div>
                  {isShort && (
                    <p className={styles.short}>
                      Only{" "}
                      {formatQuantity(
                        Math.max(0, material.stock),
                        material.unit,
                      )}{" "}
                      in stock.
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          <button
            type="button"
            className={ui.button}
            disabled={materials.length >= MAX_MATERIALS}
            onClick={() =>
              setTyped([
                ...materials,
                { key: newKey(), productId: "", quantity: "1" },
              ])
            }
          >
            Add raw material
          </button>
        </section>

        <section className={ui.card} aria-label="Steps">
          <h2 className={ui.cardTitle}>Steps, in order</h2>
          <ol className={styles.lines}>
            {steps.map((step, index) => (
              <li key={step.key} className={styles.stepLine}>
                <span className={styles.count} aria-hidden="true">
                  {index + 1}
                </span>
                <input
                  required
                  maxLength={60}
                  aria-label={`Name of step ${index + 1}`}
                  placeholder="Such as welding"
                  value={step.name}
                  onChange={(event) =>
                    setSteps(
                      steps.map((old) =>
                        old.key === step.key
                          ? { ...old, name: event.target.value }
                          : old,
                      ),
                    )
                  }
                  className={ui.input}
                />
                <Remove
                  label={`Remove step ${index + 1}`}
                  disabled={steps.length === 1}
                  onClick={() =>
                    setSteps(steps.filter(({ key }) => key !== step.key))
                  }
                />
              </li>
            ))}
          </ol>
          <button
            type="button"
            className={ui.button}
            disabled={steps.length >= MAX_STEPS}
            onClick={() => setSteps([...steps, { key: newKey(), name: "" }])}
          >
            Add step
          </button>
        </section>

        <section className={ui.card} aria-label="Save">
          <label className={styles.noteField}>
            Note (optional)
            <input name="note" maxLength={500} className={ui.input} />
          </label>
          <p className={`${ui.note} my-4`}>
            The raw materials leave your stock now. The finished product goes
            into stock after the last step.
          </p>
          <div className={styles.buttons}>
            <button className={ui.primary} disabled={busy}>
              {busy ? "Starting…" : "Start production"}
            </button>
            <Link className={ui.button} href={PATH}>
              Cancel
            </Link>
          </div>
        </section>
      </form>
    </>
  );
}

function Remove({
  label,
  disabled,
  onClick,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.remove}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <svg viewBox="0 0 18 18" aria-hidden="true">
        <path d="m4 4 10 10M14 4 4 14" />
      </svg>
    </button>
  );
}
