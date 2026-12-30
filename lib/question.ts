// Works out what a question asks for, without AI: by the words in it, in
// Malayalam, Malayalam in English letters, or English.

import { addDays, fromDay, toDay } from "./format";

export type Place =
  | "overview"
  | "activity"
  | "orders"
  | "sales"
  | "sales-returns"
  | "customers"
  | "purchases"
  | "purchase-returns"
  | "suppliers"
  | "production"
  | "products"
  | "categories";

export type Topic =
  | "sales"
  | "purchases"
  | "profit"
  | "vat"
  | "pay"
  | "receive"
  | "production"
  | "stock"
  | "orders"
  | "price";

/** Both days are included. */
export type Period = { from: string; to: string; name: string };

export type Question = {
  topics: Topic[];
  /** Empty when none was mentioned. */
  periods: Period[];
  /** The page they mention. */
  place: Place | null;
  /** Says "page" itself, as in "open the product page". */
  isPage: boolean;
  opens: boolean;
  edits: boolean;
  adds: boolean;
  /** Such as 5 in "production 5". */
  number: number | null;
  finished: boolean;
  /** What's left to look for names in. */
  words: string[];
};

const TOPICS: [Topic, RegExp][] = [
  [
    "sales",
    /\bsales?\b|\bsails?\b|\bsold\b|\bvitt?[au]|\bvilp|സെയിൽ|സെയ്ൽ|സേൽസ|വിൽപ|വില്പ|വിറ്റ/,
  ],
  ["purchases", /purchas|\bparchas|\bbought\b|\bvaa?ngi|പർച്ച|പർചേ|പർചെ|വാങ്ങ/],
  ["profit", /\bprofits?\b|\blaa?bh|ലാഭ/],
  ["vat", /\bvat\b|വാറ്റ/],
  [
    "pay",
    /\bto pay\b(?! us)|\bpayables?\b|\b(we|i) owe\b|\bkodukk|\badakk|കൊടുക്കാ|കൊടുക്കണ|കൊടുക്കേ|അടയ്ക്കാ|അടക്കാ/,
  ],
  [
    "receive",
    /\brec(ei|ie|i|e)v(e|able)|\bowes?\b(?<!\b(we|i) owe)|\bto get\b|\bpay us\b|\bkitt[aeu]|കിട്ടാ|കിട്ടണ|കിട്ടേ|കിട്ടുവാ|ലഭിക്കാ/,
  ],
  [
    "production",
    /\bproduction|\bprodakshan|\bnirm|\bbeing made\b|പ്രൊഡക്ഷ|പ്രോഡക്ഷ|പ്രൊഡക്ക്ഷ|നിർമ്മാ|നിർമാ/,
  ],
  ["stock", /\bstoc?ks?\b|സ്റ്റോക്/],
  ["orders", /\borders?\b|ഓർഡ/],
  ["price", /\bprices?\b|\brates?\b|\bvila\b|വില(?!്)|റേറ്റ|പ്രൈസ/],
];

const topicPattern = (topic: Topic) => TOPICS.find(([name]) => name === topic)![1];

// When two start at the same word, the first one here counts.
const PLACES: [Place, RegExp][] = [
  ["sales-returns", /\bsales? returns?\b|\breturns? sales?\b|(സെയിൽ|സെയ്ൽ|സേൽ)\S*\s*റിട്ടേ/],
  ["purchase-returns", /\bpurchases? returns?\b|\breturns? purchases?\b|(പർച്ച|പർചേ|പർചെ)\S*\s*റിട്ടേ/],
  ["orders", topicPattern("orders")],
  ["sales", topicPattern("sales")],
  ["purchases", topicPattern("purchases")],
  ["production", topicPattern("production")],
  ["customers", /\bcustomers?\b|കസ്റ്റമ/],
  ["suppliers", /\bsuppl(ier|yer)s?\b|സപ്ല/],
  ["products", /\bprodu?cts?\b|\bitems?\b|പ്രൊഡക്റ്റ|പ്രൊഡക്ട|പ്രോഡക്റ്റ|പ്രോഡക്ട/],
  ["categories", /\bcat[ae]gor(y|ies)\b|ാറ്റഗ/],
  ["activity", /\bactivit(y|ies)\b|ആക്ടിവ|ആക്റ്റിവ/],
  ["overview", /\boverview\b|\bdash ?board\b|\bhome\b|\bmain page\b|ഓവർവ|ഡാഷ്|ഹോം/],
];

const MONTHS: [RegExp, name: string][] = [
  [/\bjan(uary)?\b|ജനുവരി/, "January"],
  [/\bfeb(ruary)?\b|ഫെബ്രുവരി/, "February"],
  [/\bmarch\b|മാർച്ച/, "March"],
  [/\bapril\b|ഏപ്രിൽ/, "April"],
  [/\bmay\b|മേയ|മെയ/, "May"],
  [/\bjune\b|ജൂൺ/, "June"],
  [/\bjuly\b|ജൂലൈ|ജൂലായ/, "July"],
  [/\baug(ust)?\b|ഓഗസ്റ്റ|ആഗസ്റ്റ/, "August"],
  [/\bsept(ember)?\b|സെപ്റ്റംബ|സെപ്തംബ/, "September"],
  [/\boct(ober)?\b|ഒക്ടോബ|ഒക്റ്റോബ/, "October"],
  [/\bnov(ember)?\b|നവംബ/, "November"],
  [/\bdec(ember)?\b|ഡിസംബ/, "December"],
];

const LAST = "\\b(?:last|previous)|കഴിഞ്ഞ|\\bkazhin\\p{L}*";
const MONTH = "month|മാസ|maa?sa";
const WEEK = "week|ആഴ്ച|aa?zh?cha";
const YEAR = "year|വർഷ|varsh";
const after = (first: string, unit: string) =>
  new RegExp(`(?:${first})[\\p{L}\\p{M}]*\\s+(?:(?:one|oru|ഒരു)\\s+)?(?:${unit})`, "u");

const YESTERDAY = /\byesterday\b|\binnale|ഇന്നലെ/;
const TODAY = /\btoday\b|\binn(u|athe)?\b|ഇന്ന(?!ലെ)/;
const DAYS = /(\d{1,3})\s*(?:days?\b|divas|ദിവസ)/;
const ALL_TIME = /\ball time\b|\bithu ?vare|ഇതുവരെ/;

const monthOf = (day: string) => day.slice(0, 7);
const lastDay = (month: string) => {
  const [year, number] = month.split("-").map(Number);
  return toDay(new Date(Date.UTC(year, number, 0)));
};

function readPeriods(text: string, today: string): Period[] {
  const found: Period[] = [];
  const add = (from: string, to: string, name: string) =>
    found.push({ from, to: to > today ? today : to, name });
  const month = monthOf(today);
  const year = today.slice(0, 4);
  // Weeks start on Monday, as working weeks do in the UAE.
  const monday = addDays(today, -((fromDay(today).getUTCDay() + 6) % 7));

  if (TODAY.test(text)) add(today, today, "Today");
  if (YESTERDAY.test(text)) {
    const day = addDays(today, -1);
    add(day, day, "Yesterday");
  }
  const days = Number(DAYS.exec(text)?.[1]);
  if (days > 0) {
    add(addDays(today, 1 - days), today, `Last ${days} days`);
  }

  const isLast = (unit: string) => after(LAST, unit).test(text);
  // A second mention of the same unit, or one without "last", is this one.
  const isThis = (unit: string) =>
    (text.match(new RegExp(unit, "g"))?.length ?? 0) > (isLast(unit) ? 1 : 0);

  if (isThis(WEEK)) add(monday, today, "This week");
  if (isLast(WEEK)) {
    add(addDays(monday, -7), addDays(monday, -1), "Last week");
  }

  const named = MONTHS.flatMap(([pattern, name], index) => {
    const match = pattern.exec(text);
    return match ? [{ match, name, number: String(index + 1).padStart(2, "0") }] : [];
  });
  const typedYear = /\b(20\d\d)\b/.exec(text)?.[1];
  for (const { match, name, number } of named) {
    // A month still to come means the one last year.
    const its =
      typedYear ??
      (isLast(YEAR) || `${year}-${number}` > month ? String(Number(year) - 1) : year);
    const start = `${its}-${number}`;
    // "5 December" or "December 5".
    const before = /(?:^|\D)(\d{1,2})(?:st|nd|rd|th)?\s*$/.exec(text.slice(0, match.index));
    const next = /^[\p{L}\p{M}]*\s*(\d{1,2})(?!\d)/u.exec(
      text.slice(match.index + match[0].length),
    );
    const date = Number(next?.[1] ?? before?.[1]);
    if (date >= 1 && date <= Number(lastDay(start).slice(8))) {
      const day = `${start}-${String(date).padStart(2, "0")}`;
      add(day, day, `${name} ${date}`);
    } else {
      add(`${start}-01`, lastDay(start), `${name} ${its}`);
    }
  }
  if (named.length === 0) {
    if (isThis(MONTH)) add(`${month}-01`, today, "This month");
    if (isLast(MONTH)) {
      const end = addDays(`${month}-01`, -1);
      add(`${monthOf(end)}-01`, end, "Last month");
    }
    if (isThis(YEAR)) add(`${year}-01-01`, today, "This year");
    if (isLast(YEAR)) {
      const its = Number(year) - 1;
      add(`${its}-01-01`, `${its}-12-31`, "Last year");
    }
    if (found.length === 0 && typedYear) {
      add(`${typedYear}-01-01`, `${typedYear}-12-31`, typedYear);
    }
  }
  if (ALL_TIME.test(text)) add("2000-01-01", today, "All time");
  // One that hasn't started has nothing to show.
  return found.filter(({ from, to }) => from <= to);
}

/** Older keyboards write ൽ and its kind as two characters and a joiner. */
const normalize = (text: string) =>
  text
    .normalize("NFC")
    .toLowerCase()
    .replace(/([നരലളണ])്\u200d/g, (_, letter: string) =>
      ({ ന: "ൻ", ര: "ർ", ല: "ൽ", ള: "ൾ", ണ: "ൺ" })[letter]!,
    )
    .replace(/[\u200c\u200d]/g, "");

// Words around the name of a page that ask for nothing else, as in "show me the
// customers list".
const AROUND = new Set(
  `the a an my our all me to show view see display list menu sidebar side bar section tab screen page main new open go please details
   return returns kanikku kanikk kaanikku kaanik kanikkoo edukku edukk edukkoo venam poku pokoo cheyyu cheyyoo ee oru
   കാണിക്കൂ കാണിക്കു കാണിക്ക് കാണിക്ക കാണിച്ചു കാണിച്ച് തരൂ തരു എടുക്കൂ എടുക്കു എടുക്ക് വേണം പോകൂ പോകു പോവുക ചെയ്യൂ ചെയ്യു ചെയ്യ് ലിസ്റ്റ് സൈഡ്ബാർ മെനു ഒരു ഈ
   റിട്ടേൺ റിട്ടേൺസ് റിട്ടേണുകൾ`.split(/\s+/),
);
const ASKS = /\b(how|which|what|who|when|why|ethra|enth\w*)\b|എത്ര|എന്ത/;
const EDITS = /\b(edit|modify)\b|\bad+ it\b|എഡിറ്റ/;
const OPENS = /\bopen\b|\bgo to\b|\bthura|\bpage\b|തുറ|ഓപ്പൺ|ഓപ്പണ|പേജ/;
const NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

/** The number of a bill or order. Recognizers write small ones as words. */
function readNumber(text: string) {
  const digits = /(?:^|\s)#?(\d{1,10})(?=[\s.,?!]|$)/.exec(text)?.[1];
  if (digits) return Number(digits);
  const word = /\b(?:number|no|order|sales?|purchase|production|edit)\.? (?!no\b|number\b)(\w+)[.?!]?(?:$| )/.exec(text)?.[1];
  const alike = { to: "two", too: "two", for: "four" }[word ?? ""] ?? word;
  return NUMBERS.indexOf(alike ?? "") + 1 || null;
}

/** The page named first. */
function readPlace(text: string) {
  let found: { place: Place; index: number } | undefined;
  for (const [place, pattern] of PLACES) {
    const index = text.search(pattern);
    if (index >= 0 && (!found || index < found.index)) found = { place, index };
  }
  return found?.place ?? null;
}

// Everyday words that could sound like a name.
const PLAIN = new Set(
  `create show view list menu sidebar section open edit modify add page go number no please can you want need automatic automatically
   the and for from much many what how which who our show tell me is are was in of on at to by it all total with where money
   ethra etra evide enth enthu entha panam aanu und undu ulla ullathu ellam ente nammude aarkk aaru aaril ninnu paranju tharu parayu
   എത്ര എവിടെ എന്ത് എന്താ എന്താണ് പണം ആണ് ആണു ഉണ്ട് ഉള്ള ഉള്ളത് എല്ലാം ആർക്ക് ആർക്കൊക്കെ ആര് ആരിൽ നിന്ന് നിന്നും നിന്നൊക്കെ പറയൂ പറയു തരൂ എത്തി എന്ന് ഒരു മൊത്തം`.split(/\s+/),
);

export function readQuestion(raw: string, today: string): Question {
  const text = normalize(raw);
  const topics = TOPICS.filter(([, pattern]) => pattern.test(text)).map(([topic]) => topic);
  const isPage = /\bpage\b|പേജ/.test(text);
  const asks = ASKS.test(text);
  const edits = !asks && EDITS.test(text);
  const place = readPlace(text);
  const words = text.match(/[\p{L}\p{M}\p{N}.]+/gu) ?? [];
  // Just the name of a page opens it. With a day or month it's about figures.
  const isBare =
    place !== null &&
    words.every((word) => AROUND.has(word) || PLACES.some(([, pattern]) => pattern.test(word)));
  const adds =
    !asks &&
    !edits &&
    (/\badd\b|\bcreate\b|\bcherkk|\bunda+kk?|ചേർക്ക|ആഡ്|ഉണ്ടാക്ക/.test(text) || (isBare && /\bnew\b/.test(text)));
  return {
    topics,
    periods: readPeriods(text, today),
    place,
    isPage,
    // Returns have a page, but no figures here.
    opens: (!asks && OPENS.test(text)) || isBare || !!place?.endsWith("returns"),
    edits,
    adds,
    number: readNumber(text),
    finished: /\bfinished\b|\bcompleted?\b|\btheern|തീർന്ന|പൂർത്തി|കഴിഞ്ഞ(?!\s*(മാസ|ആഴ്ച|വർഷ|\d))/.test(text),
    words: words.filter(
      (word) =>
        !PLAIN.has(word) &&
        ![...TOPICS, ...PLACES].some(([, pattern]) => pattern.test(word)),
    ),
  };
}

const LETTERS: Record<string, string> = {
  ക: "k", ഖ: "k", ഗ: "g", ഘ: "g", ങ: "n", ച: "ch", ഛ: "ch", ജ: "j", ഝ: "j", ഞ: "n",
  ട: "t", ഠ: "t", ഡ: "d", ഢ: "d", ണ: "n", ത: "t", ഥ: "t", ദ: "d", ധ: "d", ന: "n",
  പ: "p", ഫ: "f", ബ: "b", ഭ: "b", മ: "m", യ: "y", ര: "r", റ: "r", ല: "l", ള: "l",
  ഴ: "l", വ: "v", ശ: "s", ഷ: "s", സ: "s", ഹ: "h",
  ൽ: "l", ൾ: "l", ൻ: "n", ൺ: "n", ർ: "r", ൿ: "k", "ം": "m",
};

/** Malayalam letters as English ones. Every vowel becomes an "a". */
const toEnglish = (word: string) =>
  word
    .replace(/റ്റ/g, "ട")
    .replace(/ന്റ/g, "ന്ട")
    .replace(/([\u0d15-\u0d39])(\u0d4d?)/g, (_, letter: string, stop: string) =>
      (LETTERS[letter] ?? "") + (stop ? "" : "a"),
    )
    .replace(/[\u0d02\u0d7a-\u0d7f]/g, (letter) => LETTERS[letter] ?? "")
    .replace(/[\u0d00-\u0d7f]/g, "a");

/**
 * How a word sounds, by its consonants, so that സ്റ്റീൽ is the same as "Steel".
 * Speech recognizers and people spell the vowels in many ways.
 */
export const getSound = (word: string) =>
  toEnglish(normalize(word))
    .replace(/ph/g, "f")
    .replace(/sh/g, "s")
    .replace(/zh/g, "l")
    .replace(/ch/g, "C")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/[cq]/g, "k")
    .replace(/x/g, "ks")
    .replace(/w/g, "v")
    .replace(/z/g, "s")
    .replace(/h/g, "")
    .replace(/(\p{L})\1+/gu, "$1")
    .replace(/[aeiouy]/g, "");

// What Malayalam adds to the end of a name: to, of, from, in, and.
const ENDING = /^(k|t|d|nt|n|nl|l|m|s)?$/;

function isSame(word: string, part: string) {
  if (/^[\d.]+$/.test(part)) return word === part;
  if (word === part) return true;
  const sound = getSound(part);
  const heard = getSound(word);
  return sound.length > 1 && heard.startsWith(sound) && ENDING.test(heard.slice(sound.length));
}

/** The ones named in the question. More than one when they match equally well. */
export function findNamed<T extends { name: string }>(words: string[], items: T[]): T[] {
  let best = 0;
  let found: T[] = [];
  for (const item of items) {
    const parts = normalize(item.name).match(/[\p{L}\p{M}\p{N}.]+/gu) ?? [];
    const matched = parts.filter((part) => words.some((word) => isSame(word, part)));
    // A number alone, such as the 2 in "2 days", names nothing.
    if (!matched.some((part) => /\p{L}{2}/u.test(part))) continue;
    const score = matched.length + matched.length / (parts.length + 1);
    if (score > best) [best, found] = [score, []];
    if (score === best) found.push(item);
  }
  return found;
}
