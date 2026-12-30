"use client";

import Link from "next/link";
import { useState } from "react";
import { DeleteDialog } from "@/app/_ui/delete-dialog";
import { Dialog } from "@/app/_ui/dialog";
import { StatusLabel } from "@/app/_ui/status-label";
import ui from "@/app/_ui/ui.module.css";
import { useSave } from "@/app/_ui/use-save";
import { formatDay, formatMoney, formatTime } from "@/lib/format";
import {
  formatQuantity,
  type MakeOption,
  type MaterialRow,
  type ProductionMap,
  type StepRow,
} from "@/lib/production-kinds";
import { roundMoney } from "@/lib/trade-kinds";
import styles from "./production.module.css";

const PATH = "/Admin/production";

type Open =
  | { mode: "finish" | "cancel" | "material" | "step" }
  | { mode: "remove"; part: "materials" | "steps"; id: string; name: string };

/** The way from purchased raw materials, through each step, to the product. */
export function ProcessMap({
  row,
  options,
}: {
  row: ProductionMap;
  /** What can be added while it isn't finished. */
  options: MakeOption[];
}) {
  const { steps, current, status, made } = row;
  const url = `/api/productions/${row.id}`;
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const isOpen = status === "PROCESSING";
  const { busy, save } = useSave();

  /** `to` past the last step finishes the production. */
  function move(to: number, count?: string) {
    if (to === steps.length && count === undefined) {
      setOpen({ mode: "finish" });
      return;
    }
    save(
      {
        url,
        method: "PATCH",
        body: JSON.stringify({ current, to, made: count }),
      },
      to === steps.length ? "Production finished" : `Now: ${steps[to].name}`,
      close,
    );
  }

  const costs = row.materials.map((line) =>
    line.unitCost === null ? null : line.unitCost * line.quantity,
  );
  const cost = costs.includes(null)
    ? null
    : roundMoney(costs.reduce<number>((sum, value) => sum + value!, 0));

  return (
    <>
      <Link className={ui.textLink} href={PATH}>
        All production
      </Link>
      <div className={`${ui.header} mt-2`}>
        <div>
          <h1 className={ui.title}>Production #{row.number}</h1>
          <p className={ui.note}>
            {row.productName} × {row.quantity.toLocaleString("en-AE")}, started{" "}
            {formatDay(row.date, true)}
          </p>
          {row.note && <p className="mt-1 wrap-anywhere">{row.note}</p>}
        </div>
        <StatusLabel status={status} />
      </div>

      {status === "CANCELLED" && (
        <p className={`${ui.card} mb-4`}>
          This production was cancelled. Its raw materials went back into stock.
        </p>
      )}

      <div className={styles.map} data-cancelled={status === "CANCELLED"}>
        <section aria-labelledby="map-materials">
          <div className={styles.mapTitles}>
            <h2>Purchased</h2>
            <h2 id="map-materials">Raw materials</h2>
          </div>
          <ul className={styles.materials}>
            {row.materials.map((line) => (
              <Material
                key={line.id}
                line={line}
                onRemove={
                  isOpen && row.materials.length > 1
                    ? () =>
                        setOpen({
                          mode: "remove",
                          part: "materials",
                          id: line.id,
                          name: line.itemName,
                        })
                    : undefined
                }
              />
            ))}
          </ul>
          {isOpen && (
            <button
              className={`${ui.button} mt-4`}
              onClick={() => setOpen({ mode: "material" })}
            >
              Add raw material
            </button>
          )}
        </section>

        <Arrow />

        <section aria-labelledby="map-steps">
          <h2 id="map-steps">Steps</h2>
          <ol className={styles.steps}>
            {steps.map((step, index) => (
              <Step
                key={step.id}
                step={step}
                index={index}
                state={
                  index < current
                    ? "done"
                    : index === current && isOpen
                      ? "now"
                      : "next"
                }
                onRemove={
                  isOpen && index > current
                    ? () =>
                        setOpen({
                          mode: "remove",
                          part: "steps",
                          id: step.id,
                          name: step.name,
                        })
                    : undefined
                }
              />
            ))}
          </ol>
          {isOpen && (
            <button
              className={`${ui.button} mt-4`}
              onClick={() => setOpen({ mode: "step" })}
            >
              Add step
            </button>
          )}
        </section>

        <Arrow />

        <section aria-labelledby="map-product">
          <h2 id="map-product">Product</h2>
          <div
            className={styles.product}
            data-state={status === "FINISHED" ? "done" : "next"}
          >
            <p className={styles.nodeName}>{row.productName}</p>
            <p className={styles.big}>
              {formatQuantity(made ?? row.quantity, row.unit)}
            </p>
            <p className={ui.note}>
              {made === null
                ? "planned"
                : made === row.quantity
                  ? "made, as planned"
                  : `made, ${row.quantity.toLocaleString("en-AE")} planned`}
            </p>
            {row.stock !== null && (
              <p className={ui.note}>
                {formatQuantity(row.stock, row.unit)} in stock now
              </p>
            )}
          </div>
        </section>
      </div>

      <div className={styles.foot}>
        <section className={ui.card} aria-label="Material cost">
          <h2 className={ui.cardTitle}>Raw material cost</h2>
          {cost === null ? (
            <p className={`${ui.note} mt-1`}>
              Not known: at least one raw material had no purchase when this
              started.
            </p>
          ) : (
            <>
              <p className={ui.statValue}>{formatMoney(cost)}</p>
              <p className={ui.note}>
                {formatMoney(roundMoney(cost / (made ?? row.quantity)))} for
                each product. Last purchase prices before VAT, without labour.
              </p>
            </>
          )}
        </section>

        {status !== "CANCELLED" && (
          <section className={ui.card} aria-label="Actions">
            <h2 className={ui.cardTitle}>
              {status === "FINISHED"
                ? "Finished"
                : `Now: ${steps[current].name}`}
            </h2>
            <label className={`${styles.noteField} mt-4`}>
              Status
              <select
                value={current}
                disabled={busy}
                onChange={(event) => move(Number(event.target.value))}
                className={`${ui.input} ${ui.picker} text-base font-normal`}
              >
                {steps.map((step, index) => (
                  <option key={step.id} value={index}>
                    {index + 1}. {step.name}
                  </option>
                ))}
                <option value={steps.length}>Finished</option>
              </select>
            </label>
            <div className={`${styles.buttons} mt-4`}>
              {isOpen && (
                <button
                  className={ui.primary}
                  disabled={busy}
                  onClick={() => move(current + 1)}
                >
                  {busy ? "Saving…" : `Finish ${steps[current].name}`}
                </button>
              )}
              <button
                className={`${ui.button} ${ui.danger}`}
                disabled={busy}
                onClick={() => setOpen({ mode: "cancel" })}
              >
                Cancel production
              </button>
            </div>
          </section>
        )}
      </div>

      {open?.mode === "material" && (
        <MaterialDialog row={row} url={url} options={options} onClose={close} />
      )}
      {open?.mode === "step" && (
        <StepDialog row={row} url={url} onClose={close} />
      )}
      {open?.mode === "remove" && (
        <DeleteDialog
          title={`Remove ${open.name}?`}
          url={`${url}/${open.part}/${open.id}`}
          success={`${open.name} removed`}
          action={["Remove", "Removing…"]}
          dismiss="Keep it"
          onClose={close}
        >
          {open.part === "materials"
            ? "All of it goes back into stock."
            : "This step hasn't started, so nothing else changes."}
        </DeleteDialog>
      )}

      {open?.mode === "finish" && (
        <Dialog label="Finish production" onClose={close}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const count = String(
                new FormData(event.currentTarget).get("made"),
              );
              move(steps.length, count);
            }}
          >
            <div className={ui.fields}>
              <label className={ui.wide}>
                How many {row.productName} came out?
                <input
                  name="made"
                  type="number"
                  required
                  min={1}
                  max={1_000_000}
                  defaultValue={row.quantity}
                  className={ui.input}
                  autoFocus
                />
                <span className={ui.hint}>
                  This many go into stock. Leave out any that were damaged.
                </span>
              </label>
            </div>
            <div className={ui.dialogActions}>
              <button
                type="button"
                className={ui.button}
                onClick={close}
              >
                Not yet
              </button>
              <button className={ui.primary} disabled={busy}>
                {busy ? "Saving…" : "Finish production"}
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {open?.mode === "cancel" && (
        <DeleteDialog
          title={`Cancel production #${row.number}?`}
          url={url}
          success="Production cancelled"
          action={["Cancel production", "Cancelling…"]}
          dismiss="Keep it"
          onClose={close}
        >
          All its raw materials go back into stock
          {made !== null &&
            `, and the ${made.toLocaleString("en-AE")} made are taken out`}
          . You can&apos;t undo this.
        </DeleteDialog>
      )}
    </>
  );
}

/** Takes more material from stock for this production. */
function MaterialDialog({
  row,
  url,
  options,
  onClose,
}: {
  row: ProductionMap;
  url: string;
  options: MakeOption[];
  onClose: () => void;
}) {
  const { busy, save } = useSave();
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const chosen = options.find((option) => option.id === productId);
  const left = chosen && chosen.stock - Number(quantity);
  // Something you make can also go into something else, so those come last.
  const usable = options
    .filter(({ id }) => id !== row.productId)
    .sort((a, b) => Number(b.isMaterial) - Number(a.isMaterial));

  return (
    <Dialog label={`Add raw material to #${row.number}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save(
            {
              url: `${url}/materials`,
              method: "POST",
              body: JSON.stringify({ productId, quantity }),
            },
            "Raw material added",
            onClose,
          );
        }}
      >
        <div className={ui.fields}>
          <label className={ui.wide}>
            Raw material
            <select
              required
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
              className={`${ui.input} ${ui.picker}`}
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
            <span className={ui.hint}>
              Not in the list?{" "}
              <Link className={ui.textLink} href="/Admin/products">
                Add it in Products
              </Link>
            </span>
          </label>
          <label className={ui.wide}>
            Quantity{chosen?.unit && ` (${chosen.unit})`}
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
          {chosen && left !== undefined && (
            <p
              className={`${ui.wide} ${left < 0 ? ui.danger : ui.note}`}
              aria-live="polite"
            >
              {left < 0
                ? `Only ${formatQuantity(Math.max(0, chosen.stock), chosen.unit)} in stock.`
                : `Stock goes from ${formatQuantity(chosen.stock, chosen.unit)} to ${formatQuantity(left, chosen.unit)}.`}
            </p>
          )}
        </div>
        <div className={ui.dialogActions}>
          <button type="button" className={ui.button} onClick={onClose}>
            Cancel
          </button>
          <button className={ui.primary} disabled={busy}>
            {busy ? "Adding…" : "Add raw material"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function StepDialog({
  row,
  url,
  onClose,
}: {
  row: ProductionMap;
  url: string;
  onClose: () => void;
}) {
  const { busy, save } = useSave();
  return (
    <Dialog label={`Add step to #${row.number}`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const fields = Object.fromEntries(new FormData(event.currentTarget));
          save(
            {
              url: `${url}/steps`,
              method: "POST",
              body: JSON.stringify(fields),
            },
            "Step added",
            onClose,
          );
        }}
      >
        <div className={ui.fields}>
          <label className={ui.wide}>
            Name
            <input
              name="name"
              required
              maxLength={60}
              placeholder="Such as welding"
              className={ui.input}
              autoFocus
            />
          </label>
          <label className={ui.wide}>
            Place
            <select
              name="before"
              defaultValue=""
              className={`${ui.input} ${ui.picker}`}
            >
              {row.steps.slice(row.current + 1).map((step) => (
                <option key={step.id} value={step.id}>
                  Before {step.name}
                </option>
              ))}
              <option value="">At the end</option>
            </select>
          </label>
        </div>
        <div className={ui.dialogActions}>
          <button type="button" className={ui.button} onClick={onClose}>
            Cancel
          </button>
          <button className={ui.primary} disabled={busy}>
            {busy ? "Adding…" : "Add step"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Material({
  line,
  onRemove,
}: {
  line: MaterialRow;
  onRemove?: () => void;
}) {
  const { sources, unit } = line;
  return (
    <li className={styles.material}>
      <ul className={styles.sources}>
        {sources.length === 0 && (
          <li className={styles.noSource}>No purchase, from opening stock</li>
        )}
        {sources.map((source) => (
          <li key={source.purchaseId}>
            <Link
              className={styles.source}
              href={`/Admin/purchases/${source.purchaseId}`}
            >
              <span className="font-semibold">{source.supplierName}</span>
              <span className={ui.note}>
                #{source.number}, {formatDay(source.date)},{" "}
                {formatQuantity(source.quantity, unit)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Arrow small />
      <div className={styles.node}>
        <p className={styles.nodeName}>{line.itemName}</p>
        <p className={ui.note}>{formatQuantity(line.quantity, unit)} used</p>
        {onRemove && <Remove name={line.itemName} onClick={onRemove} />}
      </div>
    </li>
  );
}

function Step({
  step,
  index,
  state,
  onRemove,
}: {
  step: StepRow;
  index: number;
  state: "done" | "now" | "next";
  onRemove?: () => void;
}) {
  return (
    <li
      className={styles.step}
      data-state={state}
      aria-current={state === "now" ? "step" : undefined}
    >
      <svg className={styles.cell} viewBox="0 0 36 40" aria-hidden="true">
        <path d="M18 2 34 11v18L18 38 2 29V11Z" />
        {state === "done" ? (
          <path className={styles.tick} d="m11 20.5 5 5 9-10" />
        ) : (
          <text x="18" y="25" textAnchor="middle">
            {index + 1}
          </text>
        )}
      </svg>
      <div>
        <p className={styles.nodeName}>{step.name}</p>
        <p className={ui.note}>
          {state === "done" && step.finishedAt
            ? `Finished ${formatTime(step.finishedAt)}`
            : state === "now" && step.startedAt
              ? `Working since ${formatTime(step.startedAt)}`
              : "Not started"}
        </p>
        {onRemove && <Remove name={step.name} onClick={onRemove} />}
      </div>
    </li>
  );
}

const Remove = ({ name, onClick }: { name: string; onClick: () => void }) => (
  <button
    className={styles.removeText}
    aria-label={`Remove ${name}`}
    onClick={onClick}
  >
    Remove
  </button>
);

const Arrow = ({ small = false }: { small?: boolean }) => (
  <svg
    className={small ? styles.smallArrow : styles.arrow}
    viewBox="0 0 24 24"
    aria-hidden="true"
  >
    <path d="M3 12h17m-6-6 6 6-6 6" />
  </svg>
);
