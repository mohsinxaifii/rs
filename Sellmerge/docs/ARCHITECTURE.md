# Sellmerge architecture

Sellmerge is one AI chat that knows and runs a seller's online stores, marketplaces and ads. Every platform feeds one shared picture of the business. The seller types one request, approves the plan, and it runs on every platform at the same time.

This document records the decisions that are expensive to change later. Change them deliberately.

## Decisions

| Area | Decision |
|---|---|
| Stack | Next.js (App Router) + TypeScript for the dashboard and API. A separate worker process runs approved tasks and syncs. |
| Database | Postgres. Drizzle ORM, SQL migrations in `drizzle/`. Local development runs PGlite (Postgres in WebAssembly) behind a Postgres socket, so nothing has to be installed. |
| Jobs | A Postgres-backed queue (`jobs` table). Jobs are claimed with `FOR UPDATE SKIP LOCKED`, retried with backoff, and protected by a unique idempotency key. |
| Tenancy | Organization → Businesses → Members. Billing and the plan belong to the organization. Platforms, products, chats and rules belong to a business. |
| Money | Integer minor units (fils, cents) plus the business's ISO 4217 currency. Percentages are basis points (2000 = 20%). No floating-point money anywhere. |
| AI | Claude (`claude-opus-5-5`) through the Anthropic TypeScript SDK's tool runner. The AI reads data through tools and can only **propose** plans. |
| Safety | Nothing changes on a platform without a person approving it. The server checks every action against the business's rules when it is proposed and again right before it runs. Every step is written to the audit log. |
| Platforms | Each platform is one adapter with the same interface (`verify`, `sync`, `apply`). Every platform works with demo data. Live connections are added one adapter at a time. |

## Core ideas

### One product, many listings

A **product** is the real thing the seller stocks (one SKU). A **listing** is that product on one platform. Listings are matched to products by SKU. Unmatched listings stay visible so they can be matched by hand.

Merged numbers for a product:

- **Stock left**: listings that draw from the same warehouse share an `inventory pool`. Total stock is the sum over pools of each pool's stock, so a shared warehouse is not counted twice. Amazon FBA or Noon fulfilled stock is its own pool.
- **Sold per day**: units sold in the last 30 days across every listing ÷ 30.
- **Runs out in**: stock left ÷ sold per day.
- **Real profit per unit**: average selling price − product cost − platform fees − ad spend per unit − delivery.

### Plans, actions and approval

1. The seller asks in plain words.
2. The AI reads the merged data and calls `propose_plan` with concrete actions. Each action sets an **absolute** value ("price to 63.00", "ad to paused"), never a relative one ("+5%"). Running the same action twice therefore gives the same result, which makes retries safe.
3. The server validates each action against the business's rules (minimum margin, largest allowed price change) and stores the plan as `pending`.
4. The seller sees every change and its rule check, can edit or remove actions, then approves.
5. Approval enqueues one job per action (idempotency key `plan_action:<id>`). The worker runs them in parallel, re-checks the rules, calls the platform adapter and records progress.
6. The plan finishes as `done`, `partial` or `failed`. Each step is in the audit log.

### Sync

The worker syncs each connection on a schedule and on demand. Demo connections are seeded once and then keep their state, so approved demo changes stay applied. Live connections pull listings, stock, costs and 30-day sales.

## Platforms

| Platform | Phase | Demo | Live |
|---|---|---|---|
| Shopify | Launch | Yes | Admin GraphQL API with an access token. Public-app OAuth is next. |
| Amazon | Launch | Yes | Needs a Selling Partner API developer registration (apply now, approval takes weeks). |
| Noon | Next | Yes | Partner API access is on request from Noon. |
| WooCommerce | Next | Yes | REST API with consumer key and secret. |
| Meta Ads | Next | Yes | Needs a Meta app with Marketing API access and app review. |
| Google Ads | Next | Yes | Needs a Google Ads API developer token (approval required). |

## Plans and limits

| Plan | Businesses | Platforms per business | Notes |
|---|---|---|---|
| Free trial (14 days) | 1 | All | Try it on real data |
| Starter | 1 | 2 | Answers, alerts and daily report |
| Growth | 1 | All | Adds tasks across every platform |
| Agency | Several | All | Client businesses and team access |

Each plan includes a monthly AI usage limit. Prices are to be decided.

## Code layout

```
src/
  app/            Next.js routes: pages under (app)/, API under api/
  db/             Drizzle schema and database client
  lib/
    platforms/    One adapter per platform, plus demo data
    ai/           Claude agent and its tools
    money.ts      Minor-unit helpers
    metrics.ts    Merged product numbers (stock, runway, profit)
    scanner.ts    Finds problems that cost money
    plans.ts      Propose, validate, approve
    queue.ts      Postgres job queue
    executor.ts   Runs one action on one platform
  worker/         The worker process
drizzle/          SQL migrations
scripts/          Dev server, migrations
```
