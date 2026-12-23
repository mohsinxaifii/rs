import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { audit } from "./audit";
import { adapterFor } from "./platforms";
import { demoDeliveryCostMinor } from "./platforms/demo";
import { PlatformError } from "./platforms/types";

/**
 * Pulls a connection's listings and ads into the database and merges them into
 * products by SKU. Demo connections are seeded once and then keep their state,
 * so changes approved in the demo stay applied.
 */
export async function syncConnection(connectionId: string): Promise<void> {
  const [row] = await db
    .select({ conn: schema.connections, business: schema.businesses })
    .from(schema.connections)
    .innerJoin(schema.businesses, eq(schema.businesses.id, schema.connections.businessId))
    .where(eq(schema.connections.id, connectionId))
    .limit(1);
  if (!row) return; // disconnected since the job was queued
  const { conn, business } = row;

  if (conn.mode === "demo") {
    const [seeded] = await db
      .select({ id: schema.listings.id })
      .from(schema.listings)
      .where(eq(schema.listings.connectionId, conn.id))
      .limit(1);
    const [seededAd] = await db
      .select({ id: schema.ads.id })
      .from(schema.ads)
      .where(eq(schema.ads.connectionId, conn.id))
      .limit(1);
    if (seeded || seededAd) {
      await backfillDemoHistory(conn, business);
      await db
        .update(schema.connections)
        .set({ status: "connected", lastError: null, lastSyncedAt: new Date() })
        .where(eq(schema.connections.id, conn.id));
      return;
    }
  }

  await db.update(schema.connections).set({ status: "syncing" }).where(eq(schema.connections.id, conn.id));

  let result;
  try {
    result = await adapterFor(conn, business.currency).sync();
  } catch (err) {
    const message = (err as Error).message;
    await db
      .update(schema.connections)
      .set({ status: "error", lastError: message })
      .where(eq(schema.connections.id, conn.id));
    throw err instanceof PlatformError ? err : new PlatformError(message, true);
  }

  await db.transaction(async (tx) => {
    // Products: create any SKU we haven't seen; fill in cost when we learn it.
    const skus = [
      ...new Set([...result.listings.map((l) => l.sku), ...result.ads.map((a) => a.sku ?? "")].filter(Boolean)),
    ];
    {
      for (const l of result.listings) {
        if (!l.sku) continue;
        await tx
          .insert(schema.products)
          .values({
            businessId: business.id,
            sku: l.sku,
            name: l.title,
            unitCostMinor: l.unitCostMinor ?? 0,
            deliveryCostMinor: conn.mode === "demo" ? demoDeliveryCostMinor(l.sku, business.currency) : 0,
          })
          .onConflictDoUpdate({
            target: [schema.products.businessId, schema.products.sku],
            set: {
              // Only fill cost if the seller hasn't set one.
              unitCostMinor: sql`CASE WHEN ${schema.products.unitCostMinor} = 0 THEN excluded.unit_cost_minor ELSE ${schema.products.unitCostMinor} END`,
            },
          });
      }
    }
    const productRows = skus.length
      ? await tx
          .select({ id: schema.products.id, sku: schema.products.sku })
          .from(schema.products)
          .where(and(eq(schema.products.businessId, business.id), inArray(schema.products.sku, skus)))
      : [];
    const productBySku = new Map(productRows.map((p) => [p.sku, p.id]));

    const now = new Date();
    for (const l of result.listings) {
      const values = {
        businessId: business.id,
        connectionId: conn.id,
        platform: conn.platform,
        productId: productBySku.get(l.sku) ?? null,
        externalId: l.externalId,
        externalMeta: l.meta ?? {},
        sku: l.sku,
        title: l.title,
        priceMinor: l.priceMinor,
        stock: l.stock,
        inventoryPool: l.inventoryPool ?? `conn:${conn.id}`,
        feeBps: l.feeBps ?? 0,
        feeFixedMinor: l.feeFixedMinor ?? 0,
        unitsSold30d: l.unitsSold30d,
        status: l.status ?? "active",
        syncedAt: now,
      };
      const [saved] = await tx
        .insert(schema.listings)
        .values(values)
        .onConflictDoUpdate({
          target: [schema.listings.connectionId, schema.listings.externalId],
          set: { ...values, inventoryPool: sql`${schema.listings.inventoryPool}` }, // keep a pool the seller set
        })
        .returning({ id: schema.listings.id });
      if (l.daily?.length) await saveDaily(tx, business.id, conn.platform, saved.id, l.priceMinor, l.daily);
    }
    // Listings that disappeared from the platform are kept but marked inactive.
    const seen = result.listings.map((l) => l.externalId);
    await tx
      .update(schema.listings)
      .set({ status: "inactive" })
      .where(
        and(
          eq(schema.listings.connectionId, conn.id),
          seen.length ? notInArray(schema.listings.externalId, seen) : sql`true`,
        ),
      );

    for (const a of result.ads) {
      const values = {
        businessId: business.id,
        connectionId: conn.id,
        platform: conn.platform,
        productId: a.sku ? (productBySku.get(a.sku) ?? null) : null,
        externalId: a.externalId,
        externalMeta: a.meta ?? {},
        sku: a.sku,
        name: a.name,
        status: a.status,
        dailyBudgetMinor: a.dailyBudgetMinor,
        spend30dMinor: a.spend30dMinor,
        revenue30dMinor: a.revenue30dMinor,
        conversions30d: a.conversions30d,
        syncedAt: now,
      };
      await tx
        .insert(schema.ads)
        .values(values)
        .onConflictDoUpdate({ target: [schema.ads.connectionId, schema.ads.externalId], set: values });
    }

    await tx
      .update(schema.connections)
      .set({ status: "connected", lastError: null, lastSyncedAt: now, accountLabel: result.accountLabel })
      .where(eq(schema.connections.id, conn.id));
  });

  // Ads synced before their product existed (e.g. Meta connected before Shopify) get linked now.
  await db.execute(sql`
    UPDATE ads SET product_id = p.id FROM products p
    WHERE ads.business_id = ${business.id} AND ads.product_id IS NULL
      AND p.business_id = ads.business_id AND p.sku = ads.sku`);

  await audit({ orgId: business.orgId, businessId: business.id }, { type: "system" }, "connection.synced", {
    platform: conn.platform,
    listings: result.listings.length,
    ads: result.ads.length,
  });
}

async function saveDaily(
  tx: Tx | typeof db,
  businessId: string,
  platform: string,
  listingId: string,
  priceMinor: number,
  daily: { day: string; units: number }[],
) {
  await tx
    .insert(schema.dailySales)
    .values(
      daily.map((d) => ({ businessId, listingId, platform, day: d.day, units: d.units, revenueMinor: d.units * priceMinor })),
    )
    .onConflictDoUpdate({
      target: [schema.dailySales.listingId, schema.dailySales.day],
      set: { units: sql`excluded.units`, revenueMinor: sql`excluded.revenue_minor` },
    });
}

/** Demo connections made before history existed get their 90 days once. */
async function backfillDemoHistory(
  conn: typeof schema.connections.$inferSelect,
  business: typeof schema.businesses.$inferSelect,
) {
  const listings = await db
    .select({ id: schema.listings.id, externalId: schema.listings.externalId, priceMinor: schema.listings.priceMinor })
    .from(schema.listings)
    .where(eq(schema.listings.connectionId, conn.id));
  if (listings.length === 0) return;
  const [has] = await db
    .select({ n: sql<number>`1` })
    .from(schema.dailySales)
    .where(inArray(schema.dailySales.listingId, listings.map((l) => l.id)))
    .limit(1);
  if (has) return;
  const remote = await adapterFor(conn, business.currency).sync();
  const byExternal = new Map(remote.listings.map((l) => [l.externalId, l]));
  for (const l of listings) {
    const r = byExternal.get(l.externalId);
    if (r?.daily) await saveDaily(db, business.id, conn.platform, l.id, l.priceMinor, r.daily);
  }
}
