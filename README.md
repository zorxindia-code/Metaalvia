This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Admin login

Admins sign in at `/Admin/login` with a password, then a 6-digit code sent by email.

1. Copy `.env.example` to `.env` and fill in the blanks.
2. `npm install`
3. `npm run db:up` starts Postgres (port 5437) and a local test inbox.
4. `npm run db:migrate` creates the tables.
5. `npm run db:seed` creates the admin from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Run it again after changing the password.
6. `npm run dev`

By default, emails only reach the local inbox at http://localhost:8025. To send real
email, set the `SMTP_*` and `MAIL_FROM` values in `.env`.

### Sessions

Signing in saves a JWT and the admin's name and email in the `AdminSession` table.
The browser only gets a session ID, in an httpOnly cookie. Sessions last 8 hours.

Wrap any admin-only API route in `verifyToken` from `lib/verify-token.ts`.

### Dashboard

- `/Admin`: overview with a sales and purchases graph for the last 7, 30 or 90 days
- `/Admin/orders`: what customers buy (table `Order`)
- `/Admin/sales`: delivered orders, plus sales admins add (table `Sale`). Changing an order's
  status to Delivered creates its sale; changing it again cancels the sale, and
  delivering it again brings the same one back. Sales are cancelled, never deleted, so invoice
  numbers have no gaps.
- `/Admin/sales/new`, `/Admin/purchases/new`: the billing page, with any number of items per bill
  (tables `SaleItem`, `PurchaseItem`). `/Admin/sales/:id` and `/Admin/purchases/:id` open a bill.
- `/Admin/sales/:id/print`, `/Admin/purchases/:id/print`: the bill on paper or as a PDF. "Save and print"
  on the billing page opens it right after saving. Your
  address, phone and TRN go in `lib/business.ts`.
- `/Admin/sales-returns`, `/Admin/purchase-returns`: items that went back (tables `SalesReturn`,
  `PurchaseReturn`)
- `/Admin/customers`, `/Admin/suppliers`: accounts, with payments (tables `Customer`, `Supplier`,
  `CustomerPayment`, `SupplierPayment`). Walk-in customers aren't stored and always pay in full.
- `/Admin/products`: what users can order, with photos on Cloudinary (table `Product`)
- `/Admin/categories`: groups of products (table `Category`). Deleting one keeps its products.
- `/Admin/purchases`: what you buy from suppliers (table `Purchase`)
- `/Admin/production`: raw materials being made into products (tables `Production`,
  `ProductionMaterial` and `ProductionStep`). Each one has a map: purchases, raw materials, steps,
  product. The materials leave the stock when it starts; what came out goes in after the last step.
  Until it's finished, raw materials and steps can be added or removed on the map, and the status
  changed to any step. A raw material is a product with the type "Raw material", so purchases and stock work the same.
- `/Admin/activity`: which admin added, changed, cancelled or deleted what (table `Activity`).
  Each line is saved together with the change itself (`lib/activity.ts`).

Every list has a search box. Products also have filters: type, stock, shop and category. It searches in the database with
`GET /api/search/:list?q=&page=` (`lib/search.ts`), waits 300 ms after the last key, and cancels
the request before it (`app/_ui/use-search.ts`).

Orders come from users. Admins add ones taken by phone or in person with
`POST /api/orders/admin`, at any price and even without enough stock. With a
customer's account chosen, the sale it becomes goes to that account. They edit orders with `PUT /api/orders/:id`, change only the
status with `PATCH /api/orders/:id`, and delete them with `DELETE /api/orders/:id`.
Admins add, edit and delete purchases with `POST /api/purchases`,
`PUT /api/purchases/:id` and `DELETE /api/purchases/:id`.
Totals are after returns, and cancelled records don't count. Amounts are in AED and "today"
follows UAE time.

### How the figures are worked out

- Stock = opening stock + received purchases - purchase returns - sales + sales returns
- Balance = sales (or purchases) - returns - money paid + money given back

- VAT = 5% on top of each price, or 0% when chosen (`lib/vat.ts`). Product prices are entered
  before VAT; the shop shows them with VAT. The overview's money figures are before VAT.
- Price on a new bill = the one on that customer's or supplier's latest bill for the product, so
  it stays until a bill changes it. The first sale starts from the product's price.
- VAT to pay = VAT on sales - VAT on purchases, after returns

Stock and balances are calculated from the records each time (`lib/stock.ts`, `lib/parties.ts`), so they
follow every edit and delete. A change that would take
more than there is in stock is refused, so enter purchases before selling what they brought. The shop
also keeps back what other orders are waiting for.

### Limits and safety

- 5 wrong passwords pause sign-in for up to 15 minutes. A browser that signed in before has its own
  count, so a stranger can't lock anyone out of it (`lib/known-device.ts`).
- A user can place 20 orders an hour. Sign-up sends 20 codes an hour per visitor and 300 a day in
  total, and at most 40 a day per visitor (`lib/rate-limit.ts`).
- A visitor can try to sign in 30 times in 15 minutes, over all accounts. Passwords are checked one
  at a time, so a flood of sign-ins can't stop the site (`lib/password.ts`).
- The visitor's address is the last one in `X-Forwarded-For`, and only a proxy on the same computer or
  private network is believed (`lib/visitor-address.ts`). Set `TRUST_PROXY=yes` if your proxy connects
  over the internet, such as a CDN, and `TRUST_PROXY=no` if there is no proxy.
- A form that arrives twice is saved once (`lib/once.ts`).
- Changes are only accepted from the site's own pages (`lib/verify-token.ts`). Security headers are in
  `next.config.ts`.
- `overrides` in `package.json` moves two packages used by the Prisma command to safe versions.
  Remove it once Prisma updates them.

## AI assistant

It is hidden. Set `SHOW_ASSISTANT="yes"` in `.env` and restart the server to show it.

"Ask" in the sidebar answers questions about sales, purchases, money and
production, typed or spoken. "New purchase" and the assistant also read a supplier's
bill (PDF or photo), compare each price with the last one, and fill in the form.
An admin checks it and saves it; the assistant itself can't change any data. It answers
in English, and opens pages and edit forms, as in "customers", "edit sale 5"
or "edit Steel Pipe".

Without a key it answers the usual questions by the words in them, for free and without
sending anything out: see `lib/question.ts` for the words. Bills can't be read then.
For AI, set `ANTHROPIC_API_KEY` in `.env` and restart the server. On your own computer,
`ant auth login` with `ANTHROPIC_PROFILE=default` works too
([ant CLI](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart)).
For more than one account, add `ANTHROPIC_API_KEY_2`, `ANTHROPIC_API_KEY_3` and so on:
when one runs out of credit or reaches a limit, the next one takes over by itself. Keys
of the same account share its limits, so a second one there doesn't help.
With a key, questions, the figures they need and the bills are sent to Anthropic. Each admin can
send 60 requests an hour. The model is set in `lib/claude.ts`.

Voice needs Chrome or Edge, and https anywhere but localhost. The browser turns speech
into text, and may use its maker's servers for it.

## User pages

- `/User`: the products (also the home page). Anyone can look, and filter by category.
- `/User/signup` and `/User/login`: an email code is needed once, at sign-up
- `/User/products/:id`: the order form, for signed-in users
- `/User/orders`: the user's own orders and their status

User sessions work like admin sessions (table `UserSession`) but last 7 days. Wrap any
API route for signed-in users in `verifyUser`. `POST /api/orders` takes the price from
the database, never from the browser.
