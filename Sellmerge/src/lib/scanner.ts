import { formatMoney } from "./money";
import { platformInfo } from "./platforms/registry";
import { listingUnitProfitMinor, marginBps, type BusinessSnapshot } from "./metrics";

/**
 * Finds problems that are costing the seller money. Rule-based and cheap, so
 * it runs on every page load; the AI is used to explain and fix, not to find.
 */

export type Finding = {
  key: string;
  severity: "high" | "medium" | "low";
  kind:
    "low_stock" | "out_of_stock" | "ad_losing_money" | "below_margin" | "price_mismatch" | "missing_cost" | "unmatched";
  title: string;
  detail: string;
  productId?: string;
  platform?: string;
  /** Rough money lost per month if nothing changes, in minor units. 0 when it can't be priced. */
  impactMinor: number;
  /** What to ask the AI to fix it. */
  prompt: string;
};

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 };

export function scan(s: BusinessSnapshot, currency: string): Finding[] {
  const out: Finding[] = [];
  const money = (m: number) => formatMoney(m, currency);
  const minMargin = s.rules.minMarginBps;
  const losingAdProducts = new Set(
    s.ads.filter((a) => a.ad.status === "active" && (a.profit30dMinor ?? 0) < 0).map((a) => a.ad.productId),
  );

  for (const pm of s.products) {
    const p = pm.product;
    const active = pm.listings.filter((l) => l.status === "active");
    if (active.length === 0) continue;

    if (p.unitCostMinor === 0) {
      out.push({
        key: `missing_cost:${p.id}`,
        severity: "medium",
        kind: "missing_cost",
        title: `${p.name}: product cost unknown`,
        detail: "Profit and margin checks can't be trusted until the cost is set.",
        productId: p.id,
        impactMinor: 0,
        prompt: `What do you need from me to work out real profit for ${p.name}?`,
      });
    }

    if (pm.runsOutInDays !== null && pm.runsOutInDays < s.rules.lowStockDays) {
      const days = Math.max(0, Math.floor(pm.runsOutInDays));
      out.push({
        key: `low_stock:${p.id}`,
        severity: days <= 3 ? "high" : "medium",
        kind: "low_stock",
        title: `${p.name} runs out in ${days} day${days === 1 ? "" : "s"}`,
        detail: `${pm.stockLeft} left, selling ${pm.soldPerDay.toFixed(1)} a day across all platforms.`,
        productId: p.id,
        // Profit lost over the next 30 days for the days it would be out of stock.
        impactMinor: Math.max(0, Math.round((30 - days) * pm.soldPerDay * Math.max(0, pm.profitPerUnitMinor + pm.adsPerUnitMinor))),
        prompt: `${p.name} is running low. What should I do until I restock?`,
      });
    }

    for (const l of active) {
      if (l.stock === 0 && l.unitsSold30d > 0) {
        out.push({
          key: `out_of_stock:${l.id}`,
          severity: "high",
          kind: "out_of_stock",
          title: `${p.name} is out of stock on ${platformInfo(l.platform).name}`,
          detail: `It sold ${l.unitsSold30d} there in the last 30 days.`,
          productId: p.id,
          platform: l.platform,
          impactMinor: Math.max(0, l.unitsSold30d * listingUnitProfitMinor(l, l.priceMinor, p, 0)),
          prompt: `${p.name} is out of stock on ${platformInfo(l.platform).name}. What are my options?`,
        });
      }
      if (p.unitCostMinor > 0) {
        const m = marginBps(listingUnitProfitMinor(l, l.priceMinor, p, pm.adsPerUnitMinor), l.priceMinor);
        const beforeAds = marginBps(listingUnitProfitMinor(l, l.priceMinor, p, 0), l.priceMinor);
        // When the price is fine and ad spend is what pushes it under, the ad finding covers it.
        const adsAreTheCause = beforeAds >= minMargin && losingAdProducts.has(p.id);
        if (m < minMargin && !adsAreTheCause) {
          out.push({
            key: `below_margin:${l.id}`,
            severity: m < 0 ? "high" : "medium",
            kind: "below_margin",
            title: `Price too low on ${platformInfo(l.platform).name}: ${p.name}`,
            detail: `${money(l.priceMinor)} leaves a ${(m / 100).toFixed(0)}% margin, under your ${minMargin / 100}% rule.`,
            productId: p.id,
            platform: l.platform,
            // What the units it sells would have earned at the rule's margin.
            impactMinor: Math.max(
              0,
              Math.round(
                l.unitsSold30d *
                  ((l.priceMinor * minMargin) / 10000 - listingUnitProfitMinor(l, l.priceMinor, p, pm.adsPerUnitMinor)),
              ),
            ),
            prompt: `The price of ${p.name} on ${platformInfo(l.platform).name} is below my margin rule. Suggest a fix.`,
          });
        }
      }
    }

    const prices = active.map((l) => l.priceMinor).sort((a, b) => a - b);
    const median = prices[Math.floor(prices.length / 2)];
    const outlier = active.find((l) => median > 0 && Math.abs(l.priceMinor - median) / median > 0.1);
    if (outlier && active.length > 1) {
      out.push({
        key: `price_mismatch:${p.id}`,
        severity: "low",
        kind: "price_mismatch",
        title: `${p.name} has different prices across platforms`,
        detail: active.map((l) => `${platformInfo(l.platform).name} ${money(l.priceMinor)}`).join(", "),
        productId: p.id,
        impactMinor: 0,
        prompt: `Should ${p.name} have the same price everywhere?`,
      });
    }
  }

  for (const am of s.ads) {
    if (am.ad.status === "active" && am.profit30dMinor !== null && am.profit30dMinor < 0) {
      out.push({
        key: `ad_losing:${am.ad.id}`,
        severity: "high",
        kind: "ad_losing_money",
        title: `Ad losing money: ${am.ad.name}`,
        detail: `${platformInfo(am.ad.platform).name}: spent ${money(am.ad.spend30dMinor)} in 30 days and lost ${money(-am.profit30dMinor)} after product costs.`,
        productId: am.ad.productId ?? undefined,
        platform: am.ad.platform,
        impactMinor: -am.profit30dMinor,
        prompt: `The ad "${am.ad.name}" is losing money. What should I do with it?`,
      });
    }
  }

  if (s.unmatchedListings.length > 0) {
    out.push({
      key: "unmatched",
      severity: "low",
      kind: "unmatched",
      title: `${s.unmatchedListings.length} listing${s.unmatchedListings.length === 1 ? "" : "s"} without a SKU`,
      detail: "They can't be merged with the same product on other platforms until they have a SKU.",
      impactMinor: 0,
      prompt: "Which of my listings have no SKU?",
    });
  }

  return out.sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.impactMinor - a.impactMinor,
  );
}
