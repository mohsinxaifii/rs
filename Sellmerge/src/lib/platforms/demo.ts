import { toMinor } from "../money";
import { platformInfo } from "./registry";
import type { ApplyRequest, PlatformAdapter, PlatformId, RemoteAd, RemoteListing, SyncResult } from "./types";

/**
 * Demo data lets someone try Sellmerge end to end before connecting real
 * accounts. Amounts are major units of the business currency (AED in the
 * sample). The numbers are chosen so the scanner has
 * real problems to find: a mug about to run out, an ad losing money, a price
 * set too low on one marketplace, and a product out of stock on Amazon.
 */

type DemoProduct = {
  sku: string;
  name: string;
  unitCost: number;
  listings: Partial<Record<PlatformId, { price: number; stock: number; sold30d: number; feeFixed?: number }>>;
  ads?: Partial<
    Record<PlatformId, { name: string; budget: number; spend: number; revenue: number; conversions: number }>
  >;
};

const DEMO_DELIVERY_COST: Record<string, number> = {
  "SM-MUG-BLK": 6,
  "SM-MUG-WHT": 6,
  "SM-CST-BMB": 5,
  "SM-BTL-750": 7,
  "SM-RUN-LIN": 8,
  "SM-POUR-01": 8,
  "SM-CDL-OUD": 5,
};

const CATALOG: DemoProduct[] = [
  {
    sku: "SM-MUG-BLK",
    name: "Black ceramic mug",
    unitCost: 22,
    listings: {
      shopify: { price: 60, stock: 14, sold30d: 75 },
      amazon: { price: 60, stock: 15, sold30d: 105, feeFixed: 3 },
      noon: { price: 60, stock: 10, sold30d: 60 },
      woocommerce: { price: 60, stock: 6, sold30d: 30 },
    },
    ads: {
      meta_ads: { name: "Black mug · Reels", budget: 40, spend: 1200, revenue: 5400, conversions: 90 },
      google_ads: { name: "Black mug · Shopping", budget: 32, spend: 960, revenue: 3600, conversions: 60 },
    },
  },
  {
    sku: "SM-MUG-WHT",
    name: "White ceramic mug",
    unitCost: 20,
    listings: {
      shopify: { price: 55, stock: 60, sold30d: 45 },
      amazon: { price: 55, stock: 80, sold30d: 60, feeFixed: 5 },
    },
  },
  {
    sku: "SM-CST-BMB",
    name: "Bamboo coaster set (4)",
    unitCost: 14,
    listings: {
      shopify: { price: 45, stock: 40, sold30d: 30 },
      noon: { price: 29, stock: 50, sold30d: 66 },
      woocommerce: { price: 45, stock: 20, sold30d: 9 },
    },
  },
  {
    sku: "SM-BTL-750",
    name: "Insulated steel bottle 750 ml",
    unitCost: 38,
    listings: {
      amazon: { price: 99, stock: 120, sold30d: 54, feeFixed: 6 },
      noon: { price: 95, stock: 40, sold30d: 30 },
      shopify: { price: 99, stock: 35, sold30d: 20 },
    },
    ads: {
      google_ads: { name: "Steel bottle · Search", budget: 15, spend: 400, revenue: 2970, conversions: 30 },
    },
  },
  {
    sku: "SM-RUN-LIN",
    name: "Linen table runner",
    unitCost: 30,
    listings: {
      shopify: { price: 85, stock: 18, sold30d: 6 },
      woocommerce: { price: 85, stock: 10, sold30d: 3 },
    },
  },
  {
    sku: "SM-POUR-01",
    name: "Ceramic pour-over set",
    unitCost: 70,
    listings: {
      shopify: { price: 189, stock: 25, sold30d: 12 },
      amazon: { price: 189, stock: 12, sold30d: 9, feeFixed: 8 },
    },
    ads: {
      meta_ads: { name: "Pour-over · Prospecting", budget: 60, spend: 1800, revenue: 1890, conversions: 10 },
    },
  },
  {
    sku: "SM-CDL-OUD",
    name: "Oud soy candle",
    unitCost: 18,
    listings: {
      shopify: { price: 55, stock: 8, sold30d: 48 },
      noon: { price: 52, stock: 4, sold30d: 24 },
      amazon: { price: 55, stock: 0, sold30d: 15, feeFixed: 5 },
    },
  },
];

/** Small seeded PRNG so demo history is the same on every machine. */
function seeded(seedText: string) {
  let h = 2166136261;
  for (const c of seedText) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** Spreads `total` units over `weights`, rounding so the parts add up exactly. */
function spread(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const raw = weights.map((w) => (w / sum) * total);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) if (left-- > 0) out[i]++;
  return out;
}

/**
 * 90 days of daily units ending today. The last 30 days add up to sold30d, so
 * the history matches the 30-day numbers everywhere else; earlier months are a
 * little lower so trends show growth. Gulf weekends (Fri, Sat) sell more.
 */
export function demoDailyHistory(seedText: string, sold30d: number, outOfStock: boolean) {
  const rand = seeded(seedText);
  const growth = 0.78 + rand() * 0.2;
  const today = new Date();
  const days = Array.from({ length: 90 }, (_, i) => {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - (89 - i));
    return d;
  });
  const weights = days.map((d) => {
    const weekday = d.getUTCDay();
    return (weekday === 5 || weekday === 6 ? 1.35 : 1) * (0.7 + rand() * 0.6);
  });
  const units: number[] = [];
  const windows = [Math.round(sold30d * growth * growth), Math.round(sold30d * growth), sold30d];
  for (let w = 0; w < 3; w++) {
    const ws = weights.slice(w * 30, w * 30 + 30);
    // An out-of-stock listing sold nothing in its last few days.
    if (w === 2 && outOfStock) for (let i = 25; i < 30; i++) ws[i] = 0;
    units.push(...spread(windows[w], ws));
  }
  return days.map((d, i) => ({ day: d.toISOString().slice(0, 10), units: units[i] }));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Demo amounts are written in major units of the business currency. */
export class DemoAdapter implements PlatformAdapter {
  constructor(
    private platform: PlatformId,
    private currency: string,
  ) {}

  async verify(): Promise<string> {
    return "Demo account";
  }

  async sync(): Promise<SyncResult> {
    const m = (major: number) => toMinor(major, this.currency);
    const info = platformInfo(this.platform);
    const listings: RemoteListing[] = [];
    const ads: RemoteAd[] = [];
    for (const p of CATALOG) {
      const l = p.listings[this.platform];
      if (l) {
        listings.push({
          externalId: `demo-${this.platform}-${p.sku}`,
          sku: p.sku,
          title: p.name,
          priceMinor: m(l.price),
          stock: l.stock,
          unitsSold30d: l.sold30d,
          feeBps: info.defaultFeeBps,
          feeFixedMinor: m(l.feeFixed ?? info.defaultFeeFixed),
          unitCostMinor: m(p.unitCost),
          // Amazon FBA and Noon fulfilled stock sit in the marketplace's own warehouse.
          inventoryPool: this.platform === "amazon" ? "amazon-fba" : this.platform === "noon" ? "noon-fbn" : undefined,
          daily: demoDailyHistory(`${this.platform}:${p.sku}`, l.sold30d, l.stock === 0),
        });
      }
      const a = p.ads?.[this.platform];
      if (a) {
        ads.push({
          externalId: `demo-ad-${this.platform}-${p.sku}`,
          sku: p.sku,
          name: a.name,
          status: "active",
          dailyBudgetMinor: m(a.budget),
          spend30dMinor: m(a.spend),
          revenue30dMinor: m(a.revenue),
          conversions30d: a.conversions,
        });
      }
    }
    return { accountLabel: "Demo account", listings, ads };
  }

  /** Simulates the platform taking a moment to apply the change. */
  async apply(req: ApplyRequest): Promise<void> {
    const steps = 4 + Math.floor(Math.random() * 5);
    for (let i = 1; i <= steps; i++) {
      await sleep(250 + Math.random() * 350);
      await req.onProgress(Math.round((i / steps) * 100));
    }
  }
}

export function demoDeliveryCostMinor(sku: string, currency: string): number {
  return toMinor(DEMO_DELIVERY_COST[sku] ?? 0, currency);
}
