import {
  bigint,
  bigserial,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/*
 * Conventions
 * - Money is integer minor units (fils, cents) in the business's currency: *_minor.
 * - Percentages are basis points: 2000 = 20%. Suffix _bps.
 * - Everything a seller owns hangs off a business; billing hangs off the organization.
 */

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const money = (name: string) => bigint(name, { mode: "number" }).notNull().default(0);

// ---------------------------------------------------------------- tenancy

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** trial | starter | growth | agency */
  plan: text("plan").notNull().default("trial"),
  trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const memberships = pgTable(
  "memberships",
  {
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** owner | admin | member | viewer */
    role: text("role").notNull().default("member"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.userId] })],
);

export const businesses = pgTable(
  "businesses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    currency: text("currency").notNull().default("AED"),
    timezone: text("timezone").notNull().default("Asia/Dubai"),
    createdAt: createdAt(),
  },
  (t) => [index("businesses_org_idx").on(t.orgId)],
);

/** The seller's rules. The AI must follow them and the server enforces them. */
export const businessRules = pgTable("business_rules", {
  businessId: uuid("business_id")
    .primaryKey()
    .references(() => businesses.id, { onDelete: "cascade" }),
  minMarginBps: integer("min_margin_bps").notNull().default(2000),
  maxPriceChangeBps: integer("max_price_change_bps").notNull().default(1500),
  lowStockDays: integer("low_stock_days").notNull().default(7),
  reportChannel: text("report_channel").notNull().default("email"),
  reportContact: text("report_contact").notNull().default(""),
  reportHour: integer("report_hour").notNull().default(8),
  /** Free-text rules the seller wants the AI to remember. */
  notes: text("notes").notNull().default(""),
});

// ---------------------------------------------------------------- platforms and data

export const connections = pgTable(
  "connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    /** demo | live */
    mode: text("mode").notNull(),
    accountLabel: text("account_label").notNull().default(""),
    credentialsEnc: text("credentials_enc"),
    /** connected | syncing | error */
    status: text("status").notNull().default("connected"),
    lastError: text("last_error"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("connections_business_platform_uq").on(t.businessId, t.platform)],
);

/** The real thing the seller stocks, merged across platforms by SKU. */
export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    sku: text("sku").notNull(),
    name: text("name").notNull(),
    unitCostMinor: money("unit_cost_minor"),
    deliveryCostMinor: money("delivery_cost_minor"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("products_business_sku_uq").on(t.businessId, t.sku)],
);

/** A product as it appears on one platform. */
export const listings = pgTable(
  "listings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => connections.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    externalId: text("external_id").notNull(),
    externalMeta: jsonb("external_meta").$type<Record<string, unknown>>().notNull().default({}),
    sku: text("sku").notNull(),
    title: text("title").notNull(),
    priceMinor: money("price_minor"),
    stock: integer("stock").notNull().default(0),
    /** Listings that draw from the same warehouse share a pool, so stock isn't counted twice. */
    inventoryPool: text("inventory_pool").notNull(),
    feeBps: integer("fee_bps").notNull().default(0),
    feeFixedMinor: money("fee_fixed_minor"),
    unitsSold30d: integer("units_sold_30d").notNull().default(0),
    /** active | inactive */
    status: text("status").notNull().default("active"),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("listings_connection_external_uq").on(t.connectionId, t.externalId),
    index("listings_business_product_idx").on(t.businessId, t.productId),
  ],
);

/** An ad or campaign that promotes a product. */
export const ads = pgTable(
  "ads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => connections.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    productId: uuid("product_id").references(() => products.id, { onDelete: "set null" }),
    externalId: text("external_id").notNull(),
    externalMeta: jsonb("external_meta").$type<Record<string, unknown>>().notNull().default({}),
    /** SKU of the promoted product, used to link the ad once that product exists. */
    sku: text("sku"),
    name: text("name").notNull(),
    /** active | paused */
    status: text("status").notNull().default("active"),
    dailyBudgetMinor: money("daily_budget_minor"),
    spend30dMinor: money("spend_30d_minor"),
    revenue30dMinor: money("revenue_30d_minor"),
    conversions30d: integer("conversions_30d").notNull().default(0),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("ads_connection_external_uq").on(t.connectionId, t.externalId),
    index("ads_business_product_idx").on(t.businessId, t.productId),
  ],
);

// ---------------------------------------------------------------- chat and plans

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("conversations_business_idx").on(t.businessId, t.createdAt)],
);

export const plans = pgTable(
  "plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id").references(() => conversations.id, { onDelete: "set null" }),
    summary: text("summary").notNull(),
    /** pending | running | done | partial | failed | rejected */
    status: text("status").notNull().default("pending"),
    /** chat | autopilot */
    source: text("source").notNull().default("chat"),
    autopilotRuleId: uuid("autopilot_rule_id"),
    approvedBy: uuid("approved_by").references(() => users.id, { onDelete: "set null" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("plans_business_idx").on(t.businessId, t.createdAt)],
);

export type ActionParams = { priceMinor?: number; stock?: number; budgetMinor?: number };
export type ActionBefore = ActionParams & { status?: string };

export const planActions = pgTable(
  "plan_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id")
      .notNull()
      .references(() => connections.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    /** set_price | set_stock | pause_ad | resume_ad | set_ad_budget */
    type: text("type").notNull(),
    /** listing | ad */
    targetKind: text("target_kind").notNull(),
    targetId: uuid("target_id").notNull(),
    label: text("label").notNull(),
    params: jsonb("params").$type<ActionParams>().notNull().default({}),
    before: jsonb("before").$type<ActionBefore>().notNull().default({}),
    /** safe | warning | blocked */
    checkStatus: text("check_status").notNull().default("safe"),
    checkNote: text("check_note").notNull().default(""),
    /** pending | queued | running | done | failed | skipped */
    status: text("status").notNull().default("pending"),
    progress: integer("progress").notNull().default(0),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("plan_actions_plan_idx").on(t.planId)],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    /** user | assistant */
    role: text("role").notNull(),
    text: text("text").notNull(),
    planId: uuid("plan_id").references(() => plans.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("messages_conversation_idx").on(t.conversationId, t.createdAt)],
);

// ---------------------------------------------------------------- jobs and audit

export const jobs = pgTable(
  "jobs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    /** execute_action | sync_connection */
    kind: text("kind").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    /** Unique: enqueueing the same work twice is a no-op. */
    idempotencyKey: text("idempotency_key").notNull().unique(),
    /** queued | running | done | failed */
    status: text("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    runAt: timestamp("run_at", { withTimezone: true }).notNull().defaultNow(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    lockedBy: text("locked_by"),
    lastError: text("last_error"),
    createdAt: createdAt(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [index("jobs_claim_idx").on(t.status, t.runAt)],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    businessId: uuid("business_id").references(() => businesses.id, { onDelete: "cascade" }),
    /** user | ai | system */
    actorType: text("actor_type").notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    event: text("event").notNull(),
    detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("audit_business_idx").on(t.businessId, t.createdAt)],
);

export const usageEvents = pgTable(
  "usage_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    /** ai_message */
    kind: text("kind").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    isFallback: boolean("is_fallback").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("usage_org_idx").on(t.orgId, t.createdAt)],
);

// ---------------------------------------------------------------- history & autopilot

/** Units sold per listing per day. Powers trends, sparklines and week-over-week change. */
export const dailySales = pgTable(
  "daily_sales",
  {
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    day: date("day", { mode: "string" }).notNull(),
    units: integer("units").notNull().default(0),
    revenueMinor: money("revenue_minor"),
  },
  (t) => [primaryKey({ columns: [t.listingId, t.day] }), index("daily_sales_business_day_idx").on(t.businessId, t.day)],
);

/**
 * A standing rule the seller turned on. Off by default. When it fires it makes
 * a plan like the AI would; the plan runs on its own only if every action
 * passes the seller's rules, otherwise it waits for approval.
 */
export const autopilotRules = pgTable(
  "autopilot_rules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    /** pause_losing_ads | pause_ads_low_stock | raise_to_margin */
    kind: text("kind").notNull(),
    enabled: boolean("enabled").notNull().default(false),
    params: jsonb("params").$type<Record<string, number>>().notNull().default({}),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    actionsTaken: integer("actions_taken").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("autopilot_business_kind_uq").on(t.businessId, t.kind)],
);

/**
 * One row per "Connect with <platform>" sign-in in progress. The id is the OAuth
 * state value: random, single use, and only valid for the user who started it.
 */
export const oauthStates = pgTable("oauth_states", {
  id: text("id").primaryKey(),
  businessId: uuid("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  platform: text("platform").notNull(),
  /** What the seller told us first, e.g. { shop } or { url }. */
  extra: jsonb("extra").$type<Record<string, string>>().notNull().default({}),
  /** Set once the sign-in finished (WooCommerce delivers keys before the seller returns). */
  connectionId: uuid("connection_id"),
  error: text("error"),
  usedAt: timestamp("used_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});
