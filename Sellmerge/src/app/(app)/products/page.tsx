import { GitMerge, MousePointerClick, Package, RefreshCw } from "lucide-react";
import { AskButton } from "@/components/assistant";
import { Meter, Readout, Screen } from "@/components/console";
import { CountUp } from "@/components/count-up";
import { HowItWorks } from "@/components/how-it-works";
import { PlatformStack } from "@/components/platform-icon";
import { ProductsTable, type ProductRow } from "@/components/products-table";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireCtx } from "@/lib/auth";
import { loadHistory } from "@/lib/history";
import { loadSnapshot } from "@/lib/metrics";
import { formatMoney } from "@/lib/money";
import { platformInfo } from "@/lib/platforms/registry";

export default async function ProductsPage() {
  const ctx = await requireCtx();
  const cur = ctx.business.currency;
  const [snap, history] = await Promise.all([loadSnapshot(ctx.business.id), loadHistory(ctx.business.id, 30)]);

  const rows: ProductRow[] = snap.products.map((pm) => ({
    id: pm.product.id,
    name: pm.product.name,
    sku: pm.product.sku,
    platforms: [...new Set(pm.listings.filter((l) => l.status === "active").map((l) => l.platform))],
    stock: pm.stockLeft,
    soldPerDay: pm.soldPerDay,
    runsOutInDays: pm.runsOutInDays,
    revenue30d: pm.revenue30dMinor,
    revenueLabel: formatMoney(pm.revenue30dMinor, cur, { round: true }),
    profitPerUnitLabel: formatMoney(pm.profitPerUnitMinor, cur),
    marginPct: pm.marginBps / 100,
    spark: history.byProduct[pm.product.id] ?? [],
  }));
  const platforms = [...new Set(rows.flatMap((r) => r.platforms))].map((id) => ({ id, name: platformInfo(id).name }));
  const minMargin = snap.rules.minMarginBps / 100;
  const low = rows.filter((r) => r.runsOutInDays !== null && r.runsOutInDays < snap.rules.lowStockDays);
  const under = rows.filter((r) => r.marginPct < minMargin);
  const top = rows[0];
  const avgMargin = snap.totals.revenue30dMinor > 0 ? (snap.totals.profit30dMinor / snap.totals.revenue30dMinor) * 100 : 0;

  return (
    <>
      <PageHeader
        icon={Package}
        title="Products"
        purpose="Every product, merged across your platforms."
        action={
          rows.length > 0 && (
            <AskButton prompt="Which of my products need attention this week, and why?" className="btn-outline h-10">
              Ask about products
            </AskButton>
          )
        }
      >
        <HowItWorks
          id="products"
          steps={[
            { icon: <RefreshCw size={16} />, text: "Synced from every platform" },
            { icon: <GitMerge size={16} />, text: "Matched into one product by SKU" },
            { icon: <MousePointerClick size={16} />, text: "Open one to see its real profit" },
          ]}
        />
      </PageHeader>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Package size={20} />}
          title="No products yet"
          body="Connect a store or marketplace and your products appear here."
          href="/platforms"
          cta="Connect a platform"
        />
      ) : (
        <>
          <Screen className="mb-8">
            <div className="grid grid-cols-2 gap-x-6 gap-y-7 p-5 lg:grid-cols-4">
              <Readout label="Products" value={<CountUp value={rows.length} />} note={<PlatformStack platforms={platforms.map((p) => p.id)} size={20} />} />
              <Readout
                label="Best seller"
                size="sm"
                value={top.name}
                note={
                  <span className="readout text-[13px] text-screen-soft">
                    {top.revenueLabel}
                    <span className="ml-1 font-sans text-screen-muted">in 30 days</span>
                  </span>
                }
              />
              <Readout
                label="Selling out soon"
                value={<CountUp value={low.length} />}
                note={low.length ? low.map((r) => r.name).join(", ") : `None in the next ${snap.rules.lowStockDays} days`}
              />
              <div>
                <Readout label="Average margin" value={<CountUp value={avgMargin} suffix="%" />} note={under.length ? `${under.length} under your ${minMargin}% rule` : `All above your ${minMargin}% rule`} />
                <Meter value={avgMargin} max={60} segments={24} height={5} marker={minMargin / 60} className="mt-3" label="Average margin against your rule" />
              </div>
            </div>
          </Screen>
          <ProductsTable rows={rows} platforms={platforms} minMarginPct={minMargin} lowStockDays={snap.rules.lowStockDays} />
        </>
      )}
      {snap.unmatchedListings.length > 0 && (
        <p className="mt-4 text-sm text-muted">
          {snap.unmatchedListings.length} listing{snap.unmatchedListings.length === 1 ? " has" : "s have"} no SKU, so{" "}
          {snap.unmatchedListings.length === 1 ? "it can't" : "they can't"} be merged yet. Add a SKU on the platform and it merges on the next sync.
        </p>
      )}
    </>
  );
}
