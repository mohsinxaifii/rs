import type { PlatformId, PlatformInfo } from "./types";

export const PLATFORMS: PlatformInfo[] = [
  {
    id: "shopify",
    name: "Shopify",
    kind: "store",
    phase: "launch",
    color: "var(--plat-shopify)",
    defaultFeeBps: 290,
    defaultFeeFixed: 1, // major units of the business currency
    connect: {
      importReady: true,
      ask: { key: "shop", label: "Your Shopify store", placeholder: "your-store.myshopify.com" },
    },
  },
  {
    id: "amazon",
    name: "Amazon",
    kind: "marketplace",
    phase: "launch",
    color: "var(--plat-amazon)",
    defaultFeeBps: 1500,
    defaultFeeFixed: 0,
    connect: { importReady: false },
  },
  {
    id: "noon",
    name: "Noon",
    kind: "marketplace",
    phase: "next",
    color: "var(--plat-noon)",
    defaultFeeBps: 1200,
    defaultFeeFixed: 2,
    connect: { importReady: false },
  },
  {
    id: "woocommerce",
    name: "WooCommerce",
    kind: "store",
    phase: "next",
    color: "var(--plat-woocommerce)",
    defaultFeeBps: 290,
    defaultFeeFixed: 1, // major units of the business currency
    connect: {
      importReady: true,
      ask: { key: "url", label: "Your store's web address", placeholder: "https://yourstore.com" },
    },
  },
  {
    id: "meta_ads",
    name: "Meta Ads",
    kind: "ads",
    phase: "next",
    color: "var(--plat-meta_ads)",
    defaultFeeBps: 0,
    defaultFeeFixed: 0,
    connect: { importReady: false },
  },
  {
    id: "google_ads",
    name: "Google Ads",
    kind: "ads",
    phase: "next",
    color: "var(--plat-google_ads)",
    defaultFeeBps: 0,
    defaultFeeFixed: 0,
    connect: { importReady: false },
  },
];

const BY_ID = new Map(PLATFORMS.map((p) => [p.id, p]));

export function platformInfo(id: string): PlatformInfo {
  const info = BY_ID.get(id as PlatformId);
  if (!info) throw new Error(`Unknown platform: ${id}`);
  return info;
}

export function isPlatformId(id: string): id is PlatformId {
  return BY_ID.has(id as PlatformId);
}

export const KIND_LABEL: Record<PlatformInfo["kind"], string> = {
  store: "Store",
  marketplace: "Marketplace",
  ads: "Advertising",
};
