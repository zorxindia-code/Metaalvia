"use client";

import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { formatDay, formatMoney, formatShortMoney } from "@/lib/format";
import styles from "@/app/_ui/ui.module.css";

type Day = { date: string; sales: number; purchases: number };

const SERIES = [
  { key: "sales", label: "Sales", color: "var(--sales)" },
  { key: "purchases", label: "Purchases", color: "var(--purchases)" },
] as const;

const HEIGHT = 280;
const EDGE = { top: 12, right: 12, bottom: 28, left: 56 };

/** A round axis maximum split into four even steps. */
function axisMax(highest: number) {
  if (highest <= 0) return 1000;
  const step = highest / 4;
  const power = 10 ** Math.floor(Math.log10(step));
  const nice = [1, 2, 2.5, 5, 10].find((size) => size * power >= step) ?? 10;
  return nice * power * 4;
}

export function MoneyChart({ days }: { days: Day[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(280, entry.contentRect.width)),
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const last = days.length - 1;
  const plotWidth = width - EDGE.left - EDGE.right;
  const plotHeight = HEIGHT - EDGE.top - EDGE.bottom;
  const max = axisMax(Math.max(...days.flatMap((d) => [d.sales, d.purchases])));
  const x = (index: number) => EDGE.left + (index / last) * plotWidth;
  const y = (value: number) => EDGE.top + plotHeight * (1 - value / max);

  const labelCount = Math.min(days.length, Math.max(3, Math.floor(plotWidth / 110)));
  const labelled = Array.from({ length: labelCount }, (_, i) =>
    Math.round((i / (labelCount - 1)) * last),
  );

  function onKeyDown(event: KeyboardEvent) {
    const moves: Record<string, number> = {
      ArrowLeft: Math.max(0, (active ?? last + 1) - 1),
      ArrowRight: Math.min(last, (active ?? last) + 1),
      Home: 0,
      End: last,
    };
    if (event.key === "Escape") setActive(null);
    if (!(event.key in moves)) return;
    event.preventDefault();
    setActive(moves[event.key]);
  }

  // The range can shrink while a day is highlighted.
  const day = active === null ? undefined : days[active];

  return (
    <>
      <div className={styles.legend}>
        {SERIES.map((series) => (
          <span key={series.key}>
            <i className={styles.key} style={{ background: series.color }} />
            {series.label}
          </span>
        ))}
      </div>

      <div
        ref={box}
        className={styles.chart}
        role="group"
        tabIndex={0}
        aria-label="Daily sales and purchases. Use the arrow keys to read each day."
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
        onPointerMove={(event) => {
          const left = event.currentTarget.getBoundingClientRect().left;
          const ratio = (event.clientX - left - EDGE.left) / plotWidth;
          setActive(Math.min(last, Math.max(0, Math.round(ratio * last))));
        }}
      >
        <svg viewBox={`0 0 ${width} ${HEIGHT}`} height={HEIGHT} aria-hidden="true">
          {[0, 1, 2, 3, 4].map((step) => {
            const value = (max / 4) * step;
            return (
              <g key={step}>
                <line
                  x1={EDGE.left}
                  x2={width - EDGE.right}
                  y1={y(value)}
                  y2={y(value)}
                  stroke="var(--grid)"
                />
                <text
                  className={styles.axis}
                  x={EDGE.left - 10}
                  y={y(value) + 4}
                  textAnchor="end"
                >
                  {formatShortMoney(value)}
                </text>
              </g>
            );
          })}
          {labelled.map((index, position) => (
            <text
              key={index}
              className={styles.axis}
              x={x(index)}
              y={HEIGHT - 6}
              textAnchor={
                position === 0
                  ? "start"
                  : position === labelCount - 1
                    ? "end"
                    : "middle"
              }
            >
              {formatDay(days[index].date)}
            </text>
          ))}
          {day && (
            <line
              x1={x(active!)}
              x2={x(active!)}
              y1={EDGE.top}
              y2={EDGE.top + plotHeight}
              stroke="var(--line)"
            />
          )}
          {SERIES.map((series) => (
            <polyline
              key={series.key}
              points={days
                .map((d, index) => `${x(index)},${y(d[series.key])}`)
                .join(" ")}
              fill="none"
              stroke={series.color}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {day &&
            SERIES.map((series) => (
              <circle
                key={series.key}
                cx={x(active!)}
                cy={y(day[series.key])}
                r={5}
                fill={series.color}
                stroke="var(--raised)"
                strokeWidth={2}
              />
            ))}
        </svg>

        {day && (
          <div
            className={styles.tooltip}
            role="status"
            style={
              x(active!) > width / 2
                ? { right: width - x(active!) + 12 }
                : { left: x(active!) + 12 }
            }
          >
            <p className={styles.note}>{formatDay(day.date, true)}</p>
            {SERIES.map((series) => (
              <p key={series.key} className={styles.tooltipRow}>
                <i className={styles.key} style={{ background: series.color }} />
                <strong>{formatMoney(day[series.key])}</strong> {series.label}
              </p>
            ))}
          </div>
        )}
      </div>

      <details className={styles.tableToggle}>
        <summary>View as a table</summary>
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Date</th>
                <th className={styles.number}>Sales</th>
                <th className={styles.number}>Purchases</th>
              </tr>
            </thead>
            <tbody>
              {days.toReversed().map((d) => (
                <tr key={d.date}>
                  <td>{formatDay(d.date, true)}</td>
                  <td className={styles.number}>{formatMoney(d.sales)}</td>
                  <td className={styles.number}>{formatMoney(d.purchases)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
