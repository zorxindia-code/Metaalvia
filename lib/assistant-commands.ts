import "server-only";
import type { ChatAnswer, ChatMessage } from "./assistant-kinds";
import { db } from "./db";
import { today } from "./format";
import { findNamed, type Place, type Question, readQuestion, type Topic } from "./question";
import { canEditTrade } from "./trade-kinds";
import { getTrade } from "./trades";

// Opens the page, or the form of one record, that someone asks for. It only
// chooses an address. They still press Save themselves.

/** Not sure when it has to ask back. Another guess, or AI, may know better. */
type Result = ChatAnswer & { unsure?: boolean };

const PLACES: Record<Place, string> = {
  overview: "/Admin",
  activity: "/Admin/activity",
  orders: "/Admin/orders",
  sales: "/Admin/sales",
  "sales-returns": "/Admin/sales-returns",
  customers: "/Admin/customers",
  purchases: "/Admin/purchases",
  "purchase-returns": "/Admin/purchase-returns",
  suppliers: "/Admin/suppliers",
  production: "/Admin/production",
  products: "/Admin/products",
  categories: "/Admin/categories",
};

/** Where to look when no page is named, as in "open the VAT". */
const TOPIC_PLACES: Partial<Record<Topic, Place>> = {
  profit: "overview",
  vat: "overview",
  pay: "suppliers",
  receive: "customers",
  stock: "products",
  price: "products",
};

const NUMBERED = { orders: "order", sales: "sale", purchases: "purchase", production: "production" };
type Numbered = keyof typeof NUMBERED;
const NAMED = {
  products: "product",
  categories: "category",
  customers: "customer",
  suppliers: "supplier",
};
type NamedPlace = keyof typeof NAMED;

const isNumbered = (place?: Place): place is Numbered => !!place && place in NUMBERED;
const isNamed = (place?: Place): place is NamedPlace => !!place && place in NAMED;

/** The largest number the column holds. */
const MAX_NUMBER = 2_147_483_647;

const openPlace = (place: Place): ChatAnswer => ({
  text: `Opening ${place.replace("-", " ")}.`,
  open: PLACES[place],
});

async function openNumber(place: Numbered, number: number): Promise<Result> {
  const noun = NUMBERED[place];
  const missing: Result = { text: `There is no ${noun} ${number}.`, unsure: true };
  if (number > MAX_NUMBER) return missing;
  const query = { where: { number }, select: { id: true } };
  const found =
    place === "orders"
      ? await db.order.findUnique(query)
      : place === "sales"
        ? await db.sale.findUnique(query)
        : place === "purchases"
          ? await db.purchase.findUnique(query)
          : await db.production.findUnique(query);
  if (!found) return missing;

  const text = `Opening ${noun} ${number}.`;
  if (place === "orders") return { text, open: `${PLACES.orders}?edit=${found.id}` };
  if (place !== "production") {
    const row = await getTrade(place, found.id);
    if (!row || !canEditTrade(place, row)) {
      return {
        text: `${text} It can't be edited, because it came from an order, has a return or was cancelled.`,
        open: `${PLACES[place]}/${found.id}/print`,
      };
    }
  }
  return { text, open: `${PLACES[place]}/${found.id}` };
}

async function openNamed(question: Question, place?: NamedPlace): Promise<Result | null> {
  const query = { select: { id: true, name: true } } as const;
  const look = (kind: NamedPlace) =>
    kind === "products"
      ? db.product.findMany(query)
      : kind === "categories"
        ? db.category.findMany(query)
        : kind === "customers"
          ? db.customer.findMany(query)
          : db.supplier.findMany(query);
  const kinds = place ? [place] : (Object.keys(NAMED) as NamedPlace[]);
  const lists = await Promise.all(
    kinds.map(async (kind) => (await look(kind)).map((item) => ({ ...item, kind }))),
  );
  const found = findNamed(question.words, lists.flat());
  if (found.length === 0) return null;
  if (found.length > 1) {
    const names = found
      .slice(0, 5)
      .map(({ name, kind }) => `${name} (${NAMED[kind]})`)
      .join("\n");
    return { text: `Which one? Say its full name.\n${names}`, unsure: true };
  }
  const [{ id, name, kind }] = found;
  const isParty = kind === "customers" || kind === "suppliers";
  return {
    text: `Opening ${NAMED[kind]} ${name}.`,
    // "Open" shows a customer's account. "Edit" opens the form.
    open: isParty && !question.edits ? `${PLACES[kind]}/${id}` : `${PLACES[kind]}?edit=${id}`,
  };
}

async function runOne(question: Question, current?: Place): Promise<Result | null> {
  const { opens, edits, adds, number } = question;
  if (!opens && !edits && !adds) return null;
  const place =
    question.place ??
    question.topics.map((topic) => TOPIC_PLACES[topic]).find((found) => found);

  if (adds) {
    if (!place) return null;
    if (!isNumbered(place)) return openPlace(place);
    return {
      text: `Opening a new ${NUMBERED[place]}.`,
      open: `${PLACES[place]}${place === "orders" ? "?edit=new" : "/new"}`,
    };
  }

  if (isNumbered(place) && number !== null) return openNumber(place, number);
  // "Open the customers page" is the list, whatever else was heard.
  if (!isNumbered(place) && (!place || isNamed(place)) && (question.edits || !question.isPage)) {
    const named = await openNamed(question, place);
    if (named) return named;
  }
  // "Edit number 5" is about the list on their screen.
  if (!place && number !== null) {
    if (isNumbered(current)) return openNumber(current, number);
    return {
      text: `Which number ${number}? Say order, sale, purchase or production.`,
      unsure: true,
    };
  }
  if (edits) {
    const kind = place ?? current;
    if (isNumbered(kind)) {
      return { text: `Which ${NUMBERED[kind]}? Say its number.`, unsure: true };
    }
    if (isNamed(kind)) {
      return { text: `Which ${NAMED[kind]}? Say its name.`, unsure: true };
    }
    if (!place) return { text: "Which one? Say its name or number.", unsure: true };
  }
  return place ? openPlace(place) : null;
}

/** The page that was mentioned, for when nothing else in the question is known. */
export function openMentioned(guesses: string[]): ChatAnswer | null {
  const place = guesses
    .map((guess) => readQuestion(guess, today()).place)
    .find((found) => found);
  return place ? openPlace(place) : null;
}

/** `path` is the page they're on. Null when nothing has to be opened. */
export async function runCommand(
  chat: ChatMessage[],
  guesses: string[],
  path: string,
): Promise<Result | null> {
  const day = today();
  const [current] =
    (Object.entries(PLACES) as [Place, string][]).find(
      ([place, page]) => place !== "overview" && (path === page || path.startsWith(`${page}/`)),
    ) ?? [];
  const run = async (texts: string[]) => {
    let first: Result | null = null;
    for (const text of texts) {
      const result = await runOne(readQuestion(text, day), current);
      if (result && !result.unsure) return result;
      first ??= result;
    }
    return first;
  };

  const result = await run(guesses);
  if (result) return result;
  // "Steel Pipe", after it asked which one.
  const [asked, reply] = chat.slice(-3, -1);
  if (reply?.role !== "assistant" || !reply.text.startsWith("Which ")) return null;
  if (guesses.some((guess) => readQuestion(guess, day).topics.length > 1)) return null;
  return run(guesses.map((guess) => `${asked.text} ${guess}`));
}
