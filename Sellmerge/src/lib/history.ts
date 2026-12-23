import { and, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * Daily sales history for trends. Days are YYYY-MM-DD strings in UTC, oldest
 * first, with every day present (zeros filled in).
 */

export type DayPoint = { day: string; units: number; revenueMinor: number };

export type History = {
  days: string[];
  total: DayPoint[];
  byPlatform: Record<string, DayPoint[]>;
  /** Units per day per product, for sparklines. */
  byProduct: Record<string, number[]>;
};

function dayList(n: number): string[] {
  const today = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - (n - 1 - i));
    return d.toISOString().slice(0, 10);
  });
}

export async function loadHistory(businessId: string, n = 90): Promise<History> {
  const days = dayList(n);
  const since = days[0];
  const [platformRows, productRows] = await Promise.all([
    db
      .select({
        day: schema.dailySales.day,
        platform: schema.dailySales.platform,
        units: sql<number>`sum(${schema.dailySales.units})::int`,
        revenue: sql<number>`sum(${schema.dailySales.revenueMinor})::bigint`,
      })
      .from(schema.dailySales)
      .where(and(eq(schema.dailySales.businessId, businessId), gte(schema.dailySales.day, since)))
      .groupBy(schema.dailySales.day, schema.dailySales.platform),
    db
      .select({
        day: schema.dailySales.day,
        productId: schema.listings.productId,
        units: sql<number>`sum(${schema.dailySales.units})::int`,
      })
      .from(schema.dailySales)
      .innerJoin(schema.listings, eq(schema.listings.id, schema.dailySales.listingId))
      .where(and(eq(schema.dailySales.businessId, businessId), gte(schema.dailySales.day, since)))
      .groupBy(schema.dailySales.day, schema.listings.productId),
  ]);

  const index = new Map(days.map((d, i) => [d, i]));
  const empty = () => days.map((day) => ({ day, units: 0, revenueMinor: 0 }));
  const total = empty();
  const byPlatform: History["byPlatform"] = {};
  for (const r of platformRows) {
    const i = index.get(String(r.day));
    if (i === undefined) continue;
    const units = Number(r.units);
    const revenue = Number(r.revenue);
    total[i].units += units;
    total[i].revenueMinor += revenue;
    const p = (byPlatform[r.platform] ??= empty());
    p[i].units += units;
    p[i].revenueMinor += revenue;
  }
  const byProduct: History["byProduct"] = {};
  for (const r of productRows) {
    const i = index.get(String(r.day));
    if (i === undefined || !r.productId) continue;
    (byProduct[r.productId] ??= days.map(() => 0))[i] += Number(r.units);
  }
  return { days, total, byPlatform, byProduct };
}

/** Sum of the last `n` points and the `n` before them, for "vs previous period". */
export function periodChange(values: number[], n = 30): { current: number; previous: number; pct: number | null } {
  const current = values.slice(-n).reduce((a, b) => a + b, 0);
  const previous = values.slice(-2 * n, -n).reduce((a, b) => a + b, 0);
  return { current, previous, pct: previous > 0 ? ((current - previous) / previous) * 100 : null };
}

/** Daily units per platform for one product. */
export async function loadProductHistory(businessId: string, productId: string, n = 90) {
  const days = dayList(n);
  const rows = await db
    .select({
      day: schema.dailySales.day,
      platform: schema.dailySales.platform,
      units: sql<number>`sum(${schema.dailySales.units})::int`,
    })
    .from(schema.dailySales)
    .innerJoin(schema.listings, eq(schema.listings.id, schema.dailySales.listingId))
    .where(
      and(
        eq(schema.dailySales.businessId, businessId),
        eq(schema.listings.productId, productId),
        gte(schema.dailySales.day, days[0]),
      ),
    )
    .groupBy(schema.dailySales.day, schema.dailySales.platform);
  const index = new Map(days.map((d, i) => [d, i]));
  const byPlatform: Record<string, number[]> = {};
  for (const r of rows) {
    const i = index.get(String(r.day));
    if (i !== undefined) (byPlatform[r.platform] ??= days.map(() => 0))[i] += Number(r.units);
  }
  return { days, byPlatform };
}
