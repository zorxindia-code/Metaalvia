import { io } from "next/cache";
import { hasClaude } from "@/lib/claude";
import { today } from "@/lib/format";
import { readEditId, readPageNumber } from "@/lib/paging";
import { getAccount, getContact, getPartyRow, listParties, listPartyOptions } from "@/lib/parties";
import { requireAdmin } from "@/lib/session";
import type { Side } from "@/lib/trade-kinds";
import {
  getLastRates,
  getTrade,
  listProductOptions,
  listReturnable,
  listReturns,
  listTrades,
} from "@/lib/trades";
import { notFound } from "next/navigation";
import { BillForm } from "./bill-form";
import { NewPurchase } from "./new-purchase";
import { PartyAccount } from "./party-account";
import { PartyManager } from "./party-manager";
import { PrintedBill } from "./printed-bill";
import { ReturnsManager } from "./returns-manager";
import { TradeManager } from "./trade-manager";

// The body of each page that exists once for sales and once for purchases.

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type Props = { side: Side; searchParams: SearchParams };

async function start(searchParams: SearchParams) {
  await requireAdmin();
  return readPageNumber((await searchParams).page);
}

export async function Trades({ side, searchParams }: Props) {
  const requested = await start(searchParams);
  const list = await listTrades(side, requested);
  return <TradeManager side={side} today={today()} {...list} />;
}

export async function NewBill({ side }: { side: Side }) {
  await requireAdmin();
  await io();
  const [parties, products] = await Promise.all([
    listPartyOptions(side),
    listProductOptions(),
  ]);
  if (side === "purchases") {
    return (
      <NewPurchase
        canReadBills={hasClaude()}
        today={today()}
        parties={parties}
        products={products}
      />
    );
  }
  return (
    <BillForm
      side={side}
      today={today()}
      parties={parties}
      products={products}
    />
  );
}

export async function Bill({
  side,
  params,
}: {
  side: Side;
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const row = await getTrade(side, (await params).id);
  if (!row) notFound();
  const [parties, products, rates] = await Promise.all([
    listPartyOptions(side),
    listProductOptions(),
    getLastRates(side, row.partyId ?? "", row.id),
  ]);
  return (
    <BillForm
      // A saved change starts the form over from the new details.
      key={JSON.stringify(row)}
      side={side}
      today={today()}
      parties={parties}
      products={products}
      row={row}
      startRates={rates}
    />
  );
}

export async function PrintBill({
  side,
  params,
}: {
  side: Side;
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const row = await getTrade(side, (await params).id);
  if (!row) notFound();
  const contact = row.partyId ? await getContact(side, row.partyId) : null;
  return <PrintedBill side={side} row={row} contact={contact} />;
}

export async function Returns({ side, searchParams }: Props) {
  const requested = await start(searchParams);
  const [list, choices] = await Promise.all([
    listReturns(side, requested),
    listReturnable(side),
  ]);
  return (
    <ReturnsManager side={side} today={today()} choices={choices} {...list} />
  );
}

export async function Parties({ side, searchParams }: Props) {
  const requested = await start(searchParams);
  const [list, linked] = await Promise.all([
    listParties(side, requested),
    getPartyRow(side, readEditId((await searchParams).edit)),
  ]);
  return <PartyManager key={linked?.id} side={side} {...list} linked={linked} />;
}

export async function Account({
  side,
  params,
  searchParams,
}: Props & { params: Promise<{ id: string }> }) {
  const requested = await start(searchParams);
  const account = await getAccount(side, (await params).id, requested);
  if (!account) notFound();
  return <PartyAccount side={side} today={today()} {...account} />;
}
