import "server-only";
import type { Prisma } from "@prisma/client";
import { record } from "./activity";
import { db } from "./db";
import { formatMoney, toDay } from "./format";
import {
  type Body,
  orNotFound,
  readDate,
  readOptionalText,
  readPhone,
  readPrice,
  readText,
} from "./inputs";
import { getPage } from "./paging";
import { partySearch } from "./search";
import type { Admin } from "./session";
import {
  type AccountEntry,
  describeItems,
  type PartyOption,
  type PartyRow,
  roundMoney,
  type Side,
  SIDES,
} from "./trade-kinds";
import { ApiError } from "./verify-token";

// Customers belong to the sales side, suppliers to the purchases side.

type Money = { traded: number; paid: number };

/**
 * What each customer or supplier traded and paid. A cancelled sale counts for
 * nothing. A cancelled purchase isn't owed, but money already paid for it still
 * counts: the supplier has it.
 */
async function getMoney(side: Side, id?: string) {
  const _sum = {
    total: true,
    returnedTotal: true,
    paid: true,
    refunded: true,
  } as const;
  const money = new Map<string, Money>();
  const add = (party: string | null, traded: number, paid: number) => {
    if (!party) return;
    const old = money.get(party) ?? { traded: 0, paid: 0 };
    money.set(party, {
      traded: roundMoney(old.traded + traded),
      paid: roundMoney(old.paid + paid),
    });
  };

  if (side === "sales") {
    const where = { customerId: id ?? { not: null }, cancelledAt: null };
    const [sales, payments] = await Promise.all([
      db.sale.groupBy({ by: ["customerId"], where, _sum }),
      db.customerPayment.groupBy({
        by: ["customerId"],
        where: { customerId: id },
        _sum: { amount: true },
      }),
    ]);
    for (const { customerId, _sum: sum } of sales) {
      add(
        customerId,
        Number(sum.total) - Number(sum.returnedTotal),
        Number(sum.paid) - Number(sum.refunded),
      );
    }
    for (const { customerId, _sum: sum } of payments) {
      add(customerId, 0, Number(sum.amount));
    }
    return money;
  }

  const [purchases, payments] = await Promise.all([
    db.purchase.groupBy({
      by: ["supplierId", "status"],
      where: { supplierId: id },
      _sum,
    }),
    db.supplierPayment.groupBy({
      by: ["supplierId"],
      where: { supplierId: id },
      _sum: { amount: true },
    }),
  ]);
  for (const { supplierId, status, _sum: sum } of purchases) {
    add(
      supplierId,
      status === "CANCELLED"
        ? 0
        : Number(sum.total) - Number(sum.returnedTotal),
      Number(sum.paid) - Number(sum.refunded),
    );
  }
  for (const { supplierId, _sum: sum } of payments) {
    add(supplierId, 0, Number(sum.amount));
  }
  return money;
}

const toPartyRow = (
  party: {
    id: string;
    name: string;
    phone: string | null;
    address: string | null;
  },
  { traded, paid }: Money = { traded: 0, paid: 0 },
): PartyRow => ({
  id: party.id,
  name: party.name,
  phone: party.phone ?? "",
  address: party.address ?? "",
  traded,
  paid,
  balance: roundMoney(traded - paid),
});

/** One page of customers or suppliers, with everything still to be paid. */
export async function listParties(
  side: Side,
  requestedPage: number,
  text = "",
) {
  const where = partySearch(text);
  const select = { id: true };
  const [matches, money] = await Promise.all([
    side === "sales"
      ? db.customer.findMany({ where, select })
      : db.supplier.findMany({ where, select }),
    getMoney(side),
  ]);
  const count = matches.length;
  const { page, pages, skip, take } = getPage(requestedPage, count);
  const query = {
    where,
    orderBy: [{ name: "asc" as const }, { id: "asc" as const }],
    skip,
    take,
  };
  const parties =
    side === "sales"
      ? await db.customer.findMany(query)
      : await db.supplier.findMany(query);
  const due = matches.reduce((sum, { id }) => {
    const { traded, paid } = money.get(id) ?? { traded: 0, paid: 0 };
    return sum + Math.max(0, traded - paid);
  }, 0);
  return {
    rows: parties.map((party) => toPartyRow(party, money.get(party.id))),
    count,
    due: roundMoney(due),
    page,
    pages,
  };
}

/** One customer or supplier to edit, or null. */
export async function getPartyRow(side: Side, id: string) {
  if (!id) return null;
  const query = { where: { id } };
  const [party, money] = await Promise.all([
    side === "sales" ? db.customer.findUnique(query) : db.supplier.findUnique(query),
    getMoney(side, id),
  ]);
  return party && toPartyRow(party, money.get(id));
}

/** Who still has something to pay or get back, the largest first. */
export async function listBalances(side: Side, text = "") {
  const query = { where: partySearch(text.trim()), select: { id: true, name: true, phone: true } };
  const [parties, money] = await Promise.all([
    side === "sales" ? db.customer.findMany(query) : db.supplier.findMany(query),
    getMoney(side),
  ]);
  const rows = parties
    .map(({ id, name, phone }) => {
      const { traded, paid } = money.get(id) ?? { traded: 0, paid: 0 };
      return { id, name, phone, balance: roundMoney(traded - paid) };
    })
    .filter(({ balance }) => balance !== 0)
    .sort((a, b) => b.balance - a.balance);
  const add = (balances: number[]) =>
    roundMoney(balances.reduce((sum, balance) => sum + balance, 0));
  return {
    matchingNames: parties.length,
    /** Still to be paid. */
    total: add(rows.map(({ balance }) => Math.max(0, balance))),
    /** Paid too much. */
    credit: add(rows.map(({ balance }) => Math.max(0, -balance))),
    rows,
  };
}

/** Every customer or supplier, for the lists in forms. */
export async function listPartyOptions(side: Side): Promise<PartyOption[]> {
  const query = {
    orderBy: { name: "asc" as const },
    select: { id: true, name: true, phone: true },
  };
  const parties =
    side === "sales"
      ? await db.customer.findMany(query)
      : await db.supplier.findMany(query);
  return parties.map((party) => ({ ...party, phone: party.phone ?? "" }));
}

/** The phone and address to print on a bill. */
export function getContact(side: Side, id: string) {
  const query = { where: { id }, select: { phone: true, address: true } };
  return side === "sales"
    ? db.customer.findUnique(query)
    : db.supplier.findUnique(query);
}

/** An account: the totals, and one page of its lines, latest first. */
export async function getAccount(side: Side, id: string, requestedPage: number) {
  const where = { id };
  const party =
    side === "sales"
      ? await db.customer.findUnique({ where })
      : await db.supplier.findUnique({ where });
  if (!party) return null;

  const include = { items: { orderBy: { position: "asc" } } } as const;
  const item = { select: { itemName: true } };
  const [trades, returns, payments, money] = await Promise.all([
    side === "sales"
      ? db.sale.findMany({ where: { customerId: id }, include })
      : db.purchase.findMany({ where: { supplierId: id }, include }),
    side === "sales"
      ? db.salesReturn
          .findMany({
            where: { item: { sale: { customerId: id } } },
            include: { item },
          })
      : db.purchaseReturn
          .findMany({
            where: { item: { purchase: { supplierId: id } } },
            include: { item },
          }),
    side === "sales"
      ? db.customerPayment.findMany({ where: { customerId: id } })
      : db.supplierPayment.findMany({ where: { supplierId: id } }),
    getMoney(side, id),
  ]);

  const { noun, returnNoun, payments: directions } = SIDES[side];
  const name = noun[0].toUpperCase() + noun.slice(1);
  const returnName = returnNoun[0].toUpperCase() + returnNoun.slice(1);
  const lines = [
    ...trades.map((trade) => {
      const isVoid = "cancelledAt" in trade && trade.cancelledAt !== null;
      const cancelled =
        isVoid || ("status" in trade && trade.status === "CANCELLED");
      return {
        id: trade.id,
        kind: "trade" as const,
        date: toDay(trade.date),
        createdAt: trade.createdAt,
        text: `${name} #${trade.number}: ${describeItems(trade.items)}${cancelled ? " (cancelled)" : ""}`,
        amount: cancelled ? 0 : Number(trade.total),
        paid: isVoid ? 0 : Number(trade.paid),
      };
    }),
    ...returns.map((entry) => ({
      id: entry.id,
      kind: "return" as const,
      date: toDay(entry.date),
      createdAt: entry.createdAt,
      text: `${returnName} #${entry.number}: ${entry.item.itemName} × ${entry.quantity}`,
      amount: -Number(entry.total),
      paid: -Number(entry.refunded),
    })),
    ...payments.map((payment) => ({
      id: payment.id,
      kind: "payment" as const,
      date: toDay(payment.date),
      createdAt: payment.createdAt,
      text: `${directions[payment.amount.isNegative() ? 1 : 0]}${payment.note && `: ${payment.note}`}`,
      amount: 0,
      paid: Number(payment.amount),
    })),
  ].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.createdAt.getTime() - b.createdAt.getTime(),
  );

  let balance = 0;
  const entries: AccountEntry[] = lines.map(
    ({ id, kind, date, text, amount, paid }) => {
      balance = roundMoney(balance + amount - paid);
      return { id, kind, date, text, amount, paid, balance };
    },
  );
  const { page, pages, skip, take } = getPage(requestedPage, entries.length);
  return {
    party: toPartyRow(party, money.get(id)),
    entries: entries.reverse().slice(skip, skip + take),
    page,
    pages,
  };
}

const readParty = (body: Body) => ({
  name: readText(body.name, "name"),
  phone: String(body.phone ?? "").trim() ? readPhone(body.phone) : null,
  address: readOptionalText(body.address, "address", 300) || null,
});

const nameOf = (side: Side, name: string) =>
  `${SIDES[side].partyNoun[0].toUpperCase()}${SIDES[side].partyNoun.slice(1)} ${name}`;

const describe = (party: {
  name: string;
  phone: string | null;
  address: string | null;
}) => [party.name, party.phone, party.address].filter(Boolean).join(", ");

export async function addParty(side: Side, body: Body, admin: Admin) {
  const data = readParty(body);
  return db.$transaction(async (tx) => {
    const { id } =
      side === "sales"
        ? await tx.customer.create({ data })
        : await tx.supplier.create({ data });
    await record(tx, admin, "Added", nameOf(side, data.name), describe(data));
    return { id };
  });
}

export async function updateParty(
  side: Side,
  id: string,
  body: Body,
  admin: Admin,
) {
  const where = { id };
  const data = readParty(body);
  await db.$transaction(async (tx) => {
    const old =
      side === "sales"
        ? await tx.customer.findUnique({ where })
        : await tx.supplier.findUnique({ where });
    if (!old) {
      throw new ApiError(404, `This ${SIDES[side].partyNoun} no longer exists.`);
    }
    if (side === "sales") await tx.customer.update({ where, data });
    else await tx.supplier.update({ where, data });
    await record(
      tx,
      admin,
      "Changed",
      nameOf(side, old.name),
      `Before: ${describe(old)}. After: ${describe(data)}.`,
    );
  });
}

export async function deleteParty(side: Side, id: string, admin: Admin) {
  const { partyNoun, title } = SIDES[side];
  const [trades, payments] =
    side === "sales"
      ? await Promise.all([
          db.sale.count({ where: { customerId: id } }),
          db.customerPayment.count({ where: { customerId: id } }),
        ])
      : await Promise.all([
          db.purchase.count({ where: { supplierId: id } }),
          db.supplierPayment.count({ where: { supplierId: id } }),
        ]);
  if (trades + payments > 0) {
    throw new ApiError(
      409,
      `This ${partyNoun} has ${title.toLowerCase()} or payments, so the account must stay.`,
    );
  }
  const where = { id };
  await db.$transaction(async (tx) => {
    const gone = await orNotFound<Parameters<typeof describe>[0]>(
      side === "sales"
        ? tx.customer.delete({ where })
        : tx.supplier.delete({ where }),
      partyNoun,
    );
    await record(tx, admin, "Deleted", nameOf(side, gone.name), describe(gone));
  });
}

/** "AED 50 on 2026-12-28, by card" */
const describePayment = (payment: {
  amount: Prisma.Decimal;
  date: Date;
  note: string;
}) =>
  `${formatMoney(Number(payment.amount))} on ${toDay(payment.date)}${payment.note && `, ${payment.note}`}`;

export async function addPayment(side: Side, body: Body, admin: Admin) {
  const id = String(body.partyId ?? "");
  const where = { id };
  const party =
    side === "sales"
      ? await db.customer.findUnique({ where })
      : await db.supplier.findUnique({ where });
  if (!party) {
    throw new ApiError(404, `This ${SIDES[side].partyNoun} no longer exists.`);
  }
  const amount = readPrice(body.amount, "amount");
  if (amount.isZero() || amount.greaterThanOrEqualTo(1e12)) {
    throw new ApiError(400, "Enter an amount above 0.");
  }
  const data = {
    amount: body.direction === "back" ? amount.negated() : amount,
    date: readDate(body.date),
    note: readOptionalText(body.note, "note", 200),
  };
  await db.$transaction(async (tx) => {
    if (side === "sales") {
      await tx.customerPayment.create({ data: { ...data, customerId: id } });
    } else {
      await tx.supplierPayment.create({ data: { ...data, supplierId: id } });
    }
    const subject = `Payment, ${SIDES[side].partyNoun} ${party.name}`;
    await record(tx, admin, "Added", subject, describePayment(data));
  });
}

export async function deletePayment(side: Side, id: string, admin: Admin) {
  const where = { id };
  await db.$transaction(async (tx) => {
    const select = { amount: true, date: true, note: true } as const;
    const party = { select: { name: true } } as const;
    const [name, gone] =
      side === "sales"
        ? await orNotFound(
            tx.customerPayment.delete({
              where,
              select: { ...select, customer: party },
            }),
            "payment",
          ).then((payment) => [payment.customer.name, payment] as const)
        : await orNotFound(
            tx.supplierPayment.delete({
              where,
              select: { ...select, supplier: party },
            }),
            "payment",
          ).then((payment) => [payment.supplier.name, payment] as const);
    const subject = `Payment, ${SIDES[side].partyNoun} ${name}`;
    await record(tx, admin, "Deleted", subject, describePayment(gone));
  });
}
