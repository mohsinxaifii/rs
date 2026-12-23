import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { applyBps } from "./money";

/**
 * Merged numbers for each product across every platform: stock left, sales
 * per day, days until it runs out, and real profit per unit after cost, fees,
 * ads and delivery. These are the numbers the AI reasons with and the rules
 * are checked against.
 */

export type Listing = typeof schema.listings.$inferSelect;
export type Ad = typeof schema.ads.$inferSelect;
export type Product = typeof schema.products.$inferSelect;
export type Rules = typeof schema.businessRules.$inferSelect;

export type ProductMetrics = {
  product: Product;
  listings: Listing[];
  ads: Ad[];
  stockLeft: number;
  unitsSold30d: number;
  soldPerDay: number;
  /** null when nothing sold in 30 days */
  runsOutInDays: number | null;
  avgPriceMinor: number;
  feesPerUnitMinor: number;
  adsPerUnitMinor: number;
  profitPerUnitMinor: number;
  marginBps: number;
  revenue30dMinor: number;
  profit30dMinor: number;
  adSpend30dMinor: number;
};

export type AdMetrics = {
  ad: Ad;
  productName: string | null;
  /** Profit the ad's sales made before paying for the ad, minus the ad spend. */
  profit30dMinor: number | null;
  roas: number | null;
};

export function listingFeeMinor(l: Pick<Listing, "feeBps" | "feeFixedMinor">, priceMinor: number): number {
  return applyBps(priceMinor, l.feeBps) + l.feeFixedMinor;
}

/** Profit for one unit sold on this listing at the given price. */
export function listingUnitProfitMinor(
  l: Pick<Listing, "feeBps" | "feeFixedMinor">,
  priceMinor: number,
  p: Pick<Product, "unitCostMinor" | "deliveryCostMinor">,
  adsPerUnitMinor: number,
): number {
  return priceMinor - p.unitCostMinor - listingFeeMinor(l, priceMinor) - adsPerUnitMinor - p.deliveryCostMinor;
}

export function marginBps(profitMinor: number, priceMinor: number): number {
  return priceMinor > 0 ? Math.round((profitMinor / priceMinor) * 10000) : 0;
}

export function computeProduct(product: Product, listingsIn: Listing[], adsIn: Ad[]): ProductMetrics {
  const listings = listingsIn.filter((l) => l.status === "active");
  const ads = adsIn;

  // Stock: listings in the same inventory pool share one warehouse; count each pool once.
  const pools = new Map<string, number>();
  for (const l of listings) pools.set(l.inventoryPool, Math.max(pools.get(l.inventoryPool) ?? 0, l.stock));
  const stockLeft = [...pools.values()].reduce((a, b) => a + b, 0);

  const unitsSold30d = listings.reduce((a, l) => a + l.unitsSold30d, 0);
  const soldPerDay = unitsSold30d / 30;
  const runsOutInDays = soldPerDay > 0 ? stockLeft / soldPerDay : null;

  // Averages weighted by what actually sells; plain average if nothing sold.
  const weight = (l: Listing) => (unitsSold30d > 0 ? l.unitsSold30d : 1);
  const totalWeight = listings.reduce((a, l) => a + weight(l), 0) || 1;
  const avgPriceMinor = Math.round(listings.reduce((a, l) => a + l.priceMinor * weight(l), 0) / totalWeight);
  const feesPerUnitMinor = Math.round(
    listings.reduce((a, l) => a + listingFeeMinor(l, l.priceMinor) * weight(l), 0) / totalWeight,
  );

  const adSpend30dMinor = ads.reduce((a, ad) => a + ad.spend30dMinor, 0);
  // Ad cost per unit looks forward: a paused ad's past spend won't be paid again.
  const activeAdSpend = ads.filter((ad) => ad.status === "active").reduce((a, ad) => a + ad.spend30dMinor, 0);
  const adsPerUnitMinor = unitsSold30d > 0 ? Math.round(activeAdSpend / unitsSold30d) : 0;

  const profitPerUnitMinor =
    avgPriceMinor - product.unitCostMinor - feesPerUnitMinor - adsPerUnitMinor - product.deliveryCostMinor;
  const revenue30dMinor = listings.reduce((a, l) => a + l.priceMinor * l.unitsSold30d, 0);
  const profit30dMinor =
    listings.reduce((a, l) => a + listingUnitProfitMinor(l, l.priceMinor, product, 0) * l.unitsSold30d, 0) -
    adSpend30dMinor;

  return {
    product,
    listings: listingsIn,
    ads,
    stockLeft,
    unitsSold30d,
    soldPerDay,
    runsOutInDays,
    avgPriceMinor,
    feesPerUnitMinor,
    adsPerUnitMinor,
    profitPerUnitMinor,
    marginBps: marginBps(profitPerUnitMinor, avgPriceMinor),
    revenue30dMinor,
    profit30dMinor,
    adSpend30dMinor,
  };
}

export function computeAd(ad: Ad, pm: ProductMetrics | undefined): AdMetrics {
  const roas = ad.spend30dMinor > 0 ? ad.revenue30dMinor / ad.spend30dMinor : null;
  if (!pm) return { ad, productName: null, profit30dMinor: null, roas };
  const profitBeforeAdsPerUnit = pm.profitPerUnitMinor + pm.adsPerUnitMinor;
  return {
    ad,
    productName: pm.product.name,
    profit30dMinor: ad.conversions30d * profitBeforeAdsPerUnit - ad.spend30dMinor,
    roas,
  };
}

export type BusinessSnapshot = {
  products: ProductMetrics[];
  ads: AdMetrics[];
  unmatchedListings: Listing[];
  rules: Rules;
  totals: { revenue30dMinor: number; profit30dMinor: number; adSpend30dMinor: number; unitsSold30d: number };
  byPlatform: Record<string, { revenue30dMinor: number; unitsSold30d: number; listings: number }>;
};

/** Everything about a business in one pass. Fine for MVP catalog sizes; paginate later. */
export async function loadSnapshot(businessId: string): Promise<BusinessSnapshot> {
  const [products, listings, ads, [rules]] = await Promise.all([
    db.select().from(schema.products).where(eq(schema.products.businessId, businessId)),
    db.select().from(schema.listings).where(eq(schema.listings.businessId, businessId)),
    db.select().from(schema.ads).where(eq(schema.ads.businessId, businessId)),
    db.select().from(schema.businessRules).where(eq(schema.businessRules.businessId, businessId)),
  ]);

  const listingsByProduct = new Map<string, Listing[]>();
  const unmatchedListings: Listing[] = [];
  for (const l of listings) {
    if (!l.productId) unmatchedListings.push(l);
    else listingsByProduct.set(l.productId, [...(listingsByProduct.get(l.productId) ?? []), l]);
  }
  const adsByProduct = new Map<string, Ad[]>();
  for (const a of ads) if (a.productId) adsByProduct.set(a.productId, [...(adsByProduct.get(a.productId) ?? []), a]);

  const productMetrics = products
    .map((p) => computeProduct(p, listingsByProduct.get(p.id) ?? [], adsByProduct.get(p.id) ?? []))
    .sort((a, b) => b.revenue30dMinor - a.revenue30dMinor);
  const pmById = new Map(productMetrics.map((pm) => [pm.product.id, pm]));
  const adMetrics = ads.map((a) => computeAd(a, a.productId ? pmById.get(a.productId) : undefined));

  const byPlatform: BusinessSnapshot["byPlatform"] = {};
  for (const l of listings) {
    if (l.status !== "active") continue;
    const b = (byPlatform[l.platform] ??= { revenue30dMinor: 0, unitsSold30d: 0, listings: 0 });
    b.revenue30dMinor += l.priceMinor * l.unitsSold30d;
    b.unitsSold30d += l.unitsSold30d;
    b.listings += 1;
  }

  return {
    products: productMetrics,
    ads: adMetrics,
    unmatchedListings,
    rules: rules ?? defaultRules(businessId),
    totals: {
      revenue30dMinor: productMetrics.reduce((a, p) => a + p.revenue30dMinor, 0),
      profit30dMinor: productMetrics.reduce((a, p) => a + p.profit30dMinor, 0),
      adSpend30dMinor: ads.reduce((a, ad) => a + ad.spend30dMinor, 0),
      unitsSold30d: productMetrics.reduce((a, p) => a + p.unitsSold30d, 0),
    },
    byPlatform,
  };
}

export async function loadProduct(businessId: string, productId: string): Promise<ProductMetrics | null> {
  const [product] = await db
    .select()
    .from(schema.products)
    .where(and(eq(schema.products.businessId, businessId), eq(schema.products.id, productId)))
    .limit(1);
  if (!product) return null;
  const [listings, ads] = await Promise.all([
    db.select().from(schema.listings).where(eq(schema.listings.productId, product.id)),
    db.select().from(schema.ads).where(eq(schema.ads.productId, product.id)),
  ]);
  return computeProduct(product, listings, ads);
}

function defaultRules(businessId: string): Rules {
  return {
    businessId,
    minMarginBps: 2000,
    maxPriceChangeBps: 1500,
    lowStockDays: 7,
    reportChannel: "email",
    reportContact: "",
    reportHour: 8,
    notes: "",
  };
}
