import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import { db, schema } from "@/db";
import { and, eq } from "drizzle-orm";
import { loadProduct, loadSnapshot, type ProductMetrics } from "../metrics";
import { toMajor, toMinor } from "../money";
import { proposePlan, supportedActions } from "../plans";
import { platformInfo } from "../platforms/registry";
import { scan } from "../scanner";

/**
 * Tools the AI uses. They read the merged business data, and one of them
 * proposes a plan. None of them changes anything on a platform: changes only
 * run after the seller approves the plan.
 *
 * Amounts in tool input and output are in major units of the business
 * currency (e.g. 63.00 AED); the database stores minor units.
 */

export type ToolScope = {
  orgId: string;
  businessId: string;
  currency: string;
  conversationId: string;
  /** Plans proposed during this turn, so the chat can show them. */
  proposedPlanIds: string[];
};

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

function productSummary(pm: ProductMetrics, currency: string) {
  const m = (v: number) => round(toMajor(v, currency));
  return {
    product_id: pm.product.id,
    sku: pm.product.sku,
    name: pm.product.name,
    stock_left: pm.stockLeft,
    sold_per_day: round(pm.soldPerDay, 1),
    runs_out_in_days: pm.runsOutInDays === null ? null : round(pm.runsOutInDays, 1),
    avg_price: m(pm.avgPriceMinor),
    profit_per_unit: m(pm.profitPerUnitMinor),
    margin_pct: round(pm.marginBps / 100, 1),
    revenue_30d: m(pm.revenue30dMinor),
    profit_30d: m(pm.profit30dMinor),
    platforms: [...new Set(pm.listings.filter((l) => l.status === "active").map((l) => l.platform))],
  };
}

function productDetail(pm: ProductMetrics, currency: string, connModes: Map<string, string>) {
  const m = (v: number) => round(toMajor(v, currency));
  return {
    ...productSummary(pm, currency),
    unit_breakdown: {
      selling_price: m(pm.avgPriceMinor),
      product_cost: m(pm.product.unitCostMinor),
      platform_fees: m(pm.feesPerUnitMinor),
      ads: m(pm.adsPerUnitMinor),
      delivery: m(pm.product.deliveryCostMinor),
      profit: m(pm.profitPerUnitMinor),
    },
    listings: pm.listings.map((l) => ({
      listing_id: l.id,
      platform: l.platform,
      title: l.title,
      price: m(l.priceMinor),
      stock: l.stock,
      inventory_pool: l.inventoryPool,
      sold_30d: l.unitsSold30d,
      fee_pct: l.feeBps / 100,
      fee_fixed: m(l.feeFixedMinor),
      status: l.status,
      can_change: supportedActions(l.platform, connModes.get(l.connectionId) ?? "demo"),
    })),
    ads: pm.ads.map((a) => ({
      ad_id: a.id,
      platform: a.platform,
      name: a.name,
      status: a.status,
      daily_budget: m(a.dailyBudgetMinor),
      spend_30d: m(a.spend30dMinor),
      revenue_30d: m(a.revenue30dMinor),
      conversions_30d: a.conversions30d,
      can_change: supportedActions(a.platform, connModes.get(a.connectionId) ?? "demo"),
    })),
  };
}

async function connectionModes(businessId: string) {
  const conns = await db
    .select({
      id: schema.connections.id,
      mode: schema.connections.mode,
      platform: schema.connections.platform,
      status: schema.connections.status,
      lastSyncedAt: schema.connections.lastSyncedAt,
    })
    .from(schema.connections)
    .where(eq(schema.connections.businessId, businessId));
  return { conns, modes: new Map(conns.map((c) => [c.id, c.mode])) };
}

export function buildTools(scope: ToolScope) {
  const { businessId, currency } = scope;
  const m = (v: number) => round(toMajor(v, currency));

  const getOverview = betaZodTool({
    name: "get_business_overview",
    description:
      "Connected platforms, the seller's rules, 30-day totals per platform, and problems found by the scanner (low stock, ads losing money, prices under the margin rule). Call this first for broad questions.",
    inputSchema: z.object({}),
    run: async () => {
      const [snap, { conns }] = await Promise.all([loadSnapshot(businessId), connectionModes(businessId)]);
      return JSON.stringify({
        currency,
        connected_platforms: conns.map((c) => ({
          platform: c.platform,
          name: platformInfo(c.platform).name,
          mode: c.mode,
          status: c.status,
          last_synced_at: c.lastSyncedAt,
        })),
        rules: {
          min_margin_pct: snap.rules.minMarginBps / 100,
          max_price_change_pct_per_change: snap.rules.maxPriceChangeBps / 100,
          low_stock_days: snap.rules.lowStockDays,
          notes: snap.rules.notes || null,
        },
        totals_30d: {
          revenue: m(snap.totals.revenue30dMinor),
          profit_after_ads: m(snap.totals.profit30dMinor),
          ad_spend: m(snap.totals.adSpend30dMinor),
          units_sold: snap.totals.unitsSold30d,
        },
        by_platform_30d: Object.fromEntries(
          Object.entries(snap.byPlatform).map(([p, v]) => [
            p,
            { revenue: m(v.revenue30dMinor), units_sold: v.unitsSold30d, listings: v.listings },
          ]),
        ),
        problems: scan(snap, currency).map((f) => ({
          severity: f.severity,
          kind: f.kind,
          title: f.title,
          detail: f.detail,
          product_id: f.productId ?? null,
        })),
        product_count: snap.products.length,
      });
    },
  });

  const listProducts = betaZodTool({
    name: "list_products",
    description:
      "Every product merged across platforms, with stock left, sales per day, days until it runs out, profit per unit and margin. Optional text filter on name or SKU.",
    inputSchema: z.object({ query: z.string().optional().describe("Filter by name or SKU, case-insensitive") }),
    run: async ({ query }) => {
      const snap = await loadSnapshot(businessId);
      const q = query?.trim().toLowerCase();
      const rows = snap.products
        .filter((pm) => !q || pm.product.name.toLowerCase().includes(q) || pm.product.sku.toLowerCase().includes(q))
        .map((pm) => productSummary(pm, currency));
      return JSON.stringify({ currency, products: rows });
    },
  });

  const getProduct = betaZodTool({
    name: "get_product",
    description:
      "Full merged context for one product: profit breakdown per unit, every listing (with listing_id, price, stock, fees) and every ad (with ad_id, spend, revenue). Use the ids from here in propose_plan. `can_change` lists the actions each listing or ad supports.",
    inputSchema: z.object({ product_id: z.string().describe("product_id from list_products") }),
    run: async ({ product_id }) => {
      const [pm, { modes }] = await Promise.all([loadProduct(businessId, product_id), connectionModes(businessId)]);
      if (!pm) throw new Error(`No product with id ${product_id}. Use list_products to find ids.`);
      return JSON.stringify({ currency, product: productDetail(pm, currency, modes) });
    },
  });

  const listAds = betaZodTool({
    name: "list_ads",
    description:
      "Every ad across ad platforms with status, daily budget, 30-day spend, revenue, ROAS and profit after product costs (negative means it loses money).",
    inputSchema: z.object({}),
    run: async () => {
      const [snap, { modes }] = await Promise.all([loadSnapshot(businessId), connectionModes(businessId)]);
      return JSON.stringify({
        currency,
        ads: snap.ads.map((a) => ({
          ad_id: a.ad.id,
          platform: a.ad.platform,
          name: a.ad.name,
          product: a.productName,
          status: a.ad.status,
          daily_budget: m(a.ad.dailyBudgetMinor),
          spend_30d: m(a.ad.spend30dMinor),
          revenue_30d: m(a.ad.revenue30dMinor),
          roas: a.roas === null ? null : round(a.roas, 2),
          profit_30d_after_ad: a.profit30dMinor === null ? null : m(a.profit30dMinor),
          can_change: supportedActions(a.ad.platform, modes.get(a.ad.connectionId) ?? "demo"),
        })),
      });
    },
  });

  const proposePlanTool = betaZodTool({
    name: "propose_plan",
    description:
      "Propose changes for the seller to approve. Nothing changes until they approve. Each action sets an absolute value on one listing or ad: set_price (new_price) and set_stock (new_stock) take a listing_id; pause_ad, resume_ad and set_ad_budget (new_daily_budget) take an ad_id. Compute exact new values yourself (e.g. 5% on 60.00 is 63.00). The server checks each action against the seller's rules and returns safe, warning or blocked per action.",
    inputSchema: z.object({
      summary: z
        .string()
        .describe(
          "One sentence describing the plan, e.g. 'Raise the black mug 5% everywhere and pause its ads until restock'",
        ),
      actions: z
        .array(
          z.object({
            type: z.enum(["set_price", "set_stock", "pause_ad", "resume_ad", "set_ad_budget"]),
            target_id: z.string().describe("listing_id for set_price/set_stock, ad_id for ad actions"),
            new_price: z.number().optional().describe(`New price in ${currency}, for set_price`),
            new_stock: z.number().int().optional().describe("New stock count, for set_stock"),
            new_daily_budget: z.number().optional().describe(`New daily budget in ${currency}, for set_ad_budget`),
          }),
        )
        .min(1),
    }),
    run: async ({ summary, actions }) => {
      const { planId, checked } = await proposePlan(
        { orgId: scope.orgId, businessId, currency },
        scope.conversationId,
        summary,
        actions.map((a) => ({
          type: a.type,
          targetId: a.target_id,
          priceMinor: a.new_price === undefined ? undefined : toMinor(a.new_price, currency),
          stock: a.new_stock,
          budgetMinor: a.new_daily_budget === undefined ? undefined : toMinor(a.new_daily_budget, currency),
        })),
      );
      scope.proposedPlanIds.push(planId);
      return JSON.stringify({
        plan_id: planId,
        status: "waiting for the seller's approval; it is shown to them as a card with Approve and Edit buttons",
        actions: checked.map((c) => ({
          platform: c.platform,
          change: c.label,
          check: c.checkStatus,
          note: c.checkNote || null,
        })),
      });
    },
  });

  return [getOverview, listProducts, getProduct, listAds, proposePlanTool];
}

/** Verifies a product belongs to the business (used by product pages to pre-fill chat). */
export async function productInBusiness(businessId: string, productId: string): Promise<boolean> {
  const [p] = await db
    .select({ id: schema.products.id })
    .from(schema.products)
    .where(and(eq(schema.products.id, productId), eq(schema.products.businessId, businessId)));
  return Boolean(p);
}
