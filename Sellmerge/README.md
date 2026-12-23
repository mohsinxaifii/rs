# Sellmerge

One AI chat that knows and runs all your online stores, marketplaces and ads. Sellers connect Shopify, Amazon, Noon, WooCommerce, Meta Ads and Google Ads; Sellmerge merges them into one picture of the business; the seller asks in plain words, approves the plan, and it runs on every platform at the same time.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the decisions behind the code.

## Run it locally

Needs Node 22+.

```bash
npm install
cp .env.example .env.local   # optional in development
npm run dev                  # local Postgres + migrations + worker + web on http://localhost:3000
```

Then either sign up at http://localhost:3000/signup and connect platforms with **Use demo data**, or create a ready-made demo login (all six platforms on demo data) in a second terminal:

```bash
npm run seed:demo            # login details are in scripts/seed-demo.ts
```

The AI chat needs Claude API access: run `ant auth login`, or set `ANTHROPIC_API_KEY` in `.env.local`, then restart. Everything else works without it.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Local Postgres (PGlite, data in `.data/`), migrations, worker and Next.js together |
| `npm run worker` | The worker on its own (production: run alongside `npm start`) |
| `npm run db:generate` | Create a migration after changing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run test:smoke` | End-to-end check against a running dev stack: merge, scan, rules, approve, parallel run, audit |
| `npm run test:connect` | Checks the Shopify and WooCommerce sign-ins end to end, with stand-ins for their servers |
| `npm run typecheck` / `npm run lint` | Static checks |

## What works today

- Sign up with a 14-day trial; organization, business and owner role created together.
- Connect all six platforms with demo data; connect **Shopify** and **WooCommerce** for real with one-click sign-in ("Connect with Shopify"). Sellers approve Sellmerge on the platform and never paste keys; the access we receive is encrypted at rest.
- Products merged across platforms by SKU: stock left, sold per day, days until it runs out, real profit per unit.
- Problem scanner: low stock, out of stock, ads losing money, prices under your margin rule, price mismatches.
- AI chat (Claude) that reads all of it and proposes plans; the server checks every change against your rules; you approve, edit or reject; the worker runs the changes in parallel with live progress; every step is in the activity log.
- Rules, daily-report preferences, plans and businesses in Settings.

## Not built yet

- Amazon, Meta Ads and Google Ads: the sign-ins are written (`src/lib/connectors/providers.ts`) but stay off until developer access is approved and importing their data is built. Noon has no public sign-in yet.
- Installing from the Shopify App Store (sign-in starts from Sellmerge today), stock changes on Shopify, WooCommerce variable products.
- Billing and plan prices, monthly AI usage limits (usage is already recorded), team invites, WhatsApp/email report delivery.

## Switching on "Connect with Shopify"

1. Create a free Shopify Partner account and an app in the Shopify Dev Dashboard.
2. Set its redirect URL to `<APP_URL>/api/connect/shopify/callback` and give it access to products, inventory and orders.
3. Put its client ID and secret in `.env.local` as `SHOPIFY_CLIENT_ID` and `SHOPIFY_CLIENT_SECRET`, and restart.

WooCommerce needs no app: set `APP_URL` to a public https address (in development, a tunnel such as cloudflared), because the store sends its keys there.

## Logo credits

- Shopify, WooCommerce, Meta and Google Ads marks: [Simple Icons](https://simpleicons.org) (CC0), in `src/lib/platforms/logos.ts`.
- Amazon (`public/logos/amazon.svg`) and Noon (`public/logos/noon.svg`, Latin wordmark only): Wikimedia Commons, marked public domain.

All are trademarks of their owners, used only to show which platforms Sellmerge connects to. Check each brand's guidelines before launch.
