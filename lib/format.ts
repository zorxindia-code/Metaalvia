// Shared by server and client code. Dates are plain days: "2026-12-29".

const TIME_ZONE = "Asia/Dubai";

const dirhams = new Intl.NumberFormat("en-AE", {
  style: "currency",
  currency: "AED",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  trailingZeroDisplay: "stripIfInteger",
});

export const formatMoney = (amount: number) => dirhams.format(amount);

/** For chart axes: 500, 20K, 1.5M. */
export function formatShortMoney(amount: number) {
  const units: [number, string][] = [
    [1_000_000_000, "B"],
    [1_000_000, "M"],
    [1_000, "K"],
  ];
  const unit = units.find(([size]) => Math.abs(amount) >= size);
  if (!unit) return String(amount);
  return `${Number((amount / unit[0]).toFixed(2))}${unit[1]}`;
}

export function formatDay(day: string, withYear = false) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-AE", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: withYear ? "numeric" : undefined,
  });
}

/** A moment on the UAE clock: "29 Dec 2026, 4:05 pm". */
export const formatTime = (moment: string) =>
  new Date(moment).toLocaleString("en-AE", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

export const toDay = (date: Date) => date.toISOString().slice(0, 10);
export const fromDay = (day: string) => new Date(`${day}T00:00:00Z`);

export function addDays(day: string, count: number) {
  const date = fromDay(day);
  date.setUTCDate(date.getUTCDate() + count);
  return toDay(date);
}

/** Today's date in the UAE. */
export const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date());
