import { eq } from "drizzle-orm";
import { ArrowLeft, Megaphone, Sparkles } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AskButton } from "@/components/assistant";
import { Spectrum } from "@/components/charts";
import { Led, Meter, Screen, Section, StackMeter } from "@/components/console";
import { CostForm } from "@/components/cost-form";
import { CountUp } from "@/components/count-up";
import { PlatformIcon } from "@/components/platform-icon";
import { ProductMark } from "@/components/product-mark";
import { db, schema } from "@/db";
import { requireCtx } from "@/lib/auth";
import { loadProductHistory } from "@/lib/history";
import { listingFeeMinor, listingUnitProfitMinor, loadProduct, marginBps } from "@/lib/metrics";
import { formatMoney, toMajor } from "@/lib/money";
import { platformInfo } from "@/lib/platforms/registry";

export default async function ProductPage({ params }: PageProps<"/products/[id]">) {
  const ctx = await requireCtx();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const pm = await loadProduct(ctx.business.id, id);
  if (!pm) notFound();
  const [[rules], history] = await Promise.all([
    db.select().from(schema.businessRules).where(eq(schema.businessRules.businessId, ctx.business.id)),
    loadProductHistory(ctx.business.id, pm.product.id),
  ]);
  const cur = ctx.business.currency;
  const money = (m: number) => formatMoney(m, cur);
  const whole = (m: number) => formatMoney(m, cur, { round: true });
  const active = pm.listings.filter((l) => l.status === "active");
  const minMargin = rules?.minMarginBps ?? 2000;
  const runway = pm.runsOutInDays;
  const unitsDaily = history.days.map((_, i) => Object.values(history.byPlatform).reduce((a, v) => a + (v[i] ?? 0), 0));

  // Where the money from one sale goes, ending with what the seller keeps.
  const parts = [
    { label: "Product cost", v: pm.product.unitCostMinor },
    { label: "Platform fees", v: pm.feesPerUnitMinor },
    { label: "Ads", v: pm.adsPerUnitMinor },
    { label: "Delivery", v: pm.product.deliveryCostMinor },
  ];
  const profit = pm.profitPerUnitMinor;
  const underRule = pm.marginBps < minMargin;

  return (
    <div>
      <Link href="/products" className="btn-ghost -ml-3 h-9 px-3 text-[13.5px]">
        <ArrowLeft size={15} /> Products
      </Link>

      <header className="mt-4 mb-9 flex flex-wrap items-center gap-x-5 gap-y-4">
        <ProductMark name={pm.product.name} size={60} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[30px] leading-tight">{pm.product.name}</h1>
          <p className="mt-1.5 flex flex-wrap items-center gap-2.5 text-[13.5px] text-muted">
            <span className="flex gap-1">
              {active.map((l) => (
                <PlatformIcon key={l.id} platform={l.platform} size={20} />
              ))}
            </span>
            {active.length} listing{active.length === 1 ? "" : "s"}, one SKU: {pm.product.sku}
          </p>
        </div>
        <AskButton prompt={`Tell me about ${pm.product.name} and what I should do with it.`} className="btn-primary h-10">
          <Sparkles size={15} /> Ask about this product
        </AskButton>
      </header>

      <Screen>
        <div className="grid lg:grid-cols-[1fr_340px]">
          <div className="p-5 sm:p-6">
            <p className="text-[12.5px] text-screen-muted">You keep, from every {money(pm.avgPriceMinor)} sale</p>
            <p className={`readout mt-3 text-[54px] ${profit < 0 ? "text-bad" : ""}`}>
              <CountUp value={profit} currency={cur} precise />
            </p>
            <div className="relative mt-7">
              <StackMeter
                parts={[...parts.map((p) => ({ value: p.v, tone: "dim" as const })), { value: Math.max(0, profit), tone: "ink" as const }]}
                segments={48}
                height={14}
                label={`Of ${money(pm.avgPriceMinor)}: ${parts.map((p) => `${p.label} ${money(p.v)}`).join(", ")}, you keep ${money(profit)}`}
              />
              <span
                className="absolute -top-2 -bottom-2 w-[2px] rounded-full bg-bad"
                style={{ left: `calc(${100 - minMargin / 100}% - 1px)` }}
                title={`Your ${minMargin / 100}% margin rule`}
                aria-hidden
              />
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5">
              {parts.map((p) => (
                <div key={p.label}>
                  <dt className="text-[12px] text-screen-muted">{p.label}</dt>
                  <dd className="readout mt-1 text-[14px] text-screen-soft">{money(p.v)}</dd>
                </div>
              ))}
              <div>
                <dt className="text-[12px] text-screen-muted">Margin</dt>
                <dd className={`readout mt-1 text-[14px] ${underRule ? "text-bad" : ""}`}>
                  {(pm.marginBps / 100).toFixed(0)}%
                  <span className="ml-1.5 font-sans text-[11.5px] font-normal text-screen-muted">rule {minMargin / 100}%</span>
                </dd>
              </div>
            </dl>
          </div>
          <div className="border-t border-[#1f1f1f] p-5 sm:p-6 lg:border-t-0 lg:border-l">
            <p className="text-[12.5px] text-screen-muted">Stock lasts</p>
            <p className="readout mt-3 text-[54px]">
              {runway === null ? "No sales" : <CountUp value={Math.floor(runway)} suffix={Math.floor(runway) === 1 ? " day" : " days"} />}
            </p>
            <div className="mt-7 grid grid-cols-10 gap-[3px]" aria-hidden>
              {Array.from({ length: 30 }, (_, i) => (
                <span
                  key={i}
                  className="seg h-3.5"
                  data-on={runway !== null && i < Math.ceil(runway) ? (pm.stockLeft <= 0 ? "bad" : "") : undefined}
                  style={{ animationDelay: `${120 + i * 25}ms` }}
                />
              ))}
            </div>
            <p className="mt-4 text-[12.5px] text-screen-muted">
              {pm.stockLeft} units left, {pm.soldPerDay.toFixed(1)} sold a day. One block is one day.
            </p>
          </div>
        </div>
        {unitsDaily.some((v) => v > 0) && (
          <div className="border-t border-[#1f1f1f] p-5 sm:p-6">
            <p className="mb-3 text-[12.5px] text-screen-muted">Units sold per day, 90 days</p>
            <Spectrum days={history.days} values={unitsDaily} rows={8} height={84} />
          </div>
        )}
      </Screen>

      <Section title="On each platform" className="mt-12">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {pm.listings.map((l) => {
            const m = marginBps(listingUnitProfitMinor(l, l.priceMinor, pm.product, pm.adsPerUnitMinor), l.priceMinor);
            const out = l.stock === 0;
            return (
              <div key={l.id} className={`rounded-[20px] border border-line bg-paper p-5 ${l.status !== "active" ? "opacity-50" : ""}`}>
                <div className="flex items-center gap-2.5">
                  <PlatformIcon platform={l.platform} size={28} />
                  <span className="text-[14px] font-medium">{platformInfo(l.platform).name}</span>
                  <span className="ml-auto" title={out ? "Out of stock" : "In stock"}>
                    <Led state={out ? "bad" : "on"} />
                  </span>
                </div>
                <p className="readout mt-5 text-[30px]">{whole(l.priceMinor)}</p>
                <Meter
                  value={m / 100}
                  max={60}
                  segments={18}
                  height={5}
                  marker={minMargin / 100 / 60}
                  tone={m < minMargin ? "bad" : undefined}
                  className="mt-4"
                  label="Margin on this platform"
                />
                <dl className="mt-4 grid grid-cols-2 gap-y-2 text-[12.5px]">
                  <dt className="text-muted">Margin</dt>
                  <dd className={`readout text-right text-[12.5px] ${m < minMargin ? "text-bad" : ""}`}>{(m / 100).toFixed(0)}%</dd>
                  <dt className="text-muted">Stock</dt>
                  <dd className={`readout text-right text-[12.5px] ${out ? "text-bad" : ""}`}>{out ? "Sold out" : l.stock}</dd>
                  <dt className="text-muted">Sold, 30 days</dt>
                  <dd className="readout text-right text-[12.5px]">{l.unitsSold30d}</dd>
                  <dt className="text-muted">Fee per sale</dt>
                  <dd className="readout text-right text-[12.5px]">{money(listingFeeMinor(l, l.priceMinor))}</dd>
                </dl>
              </div>
            );
          })}
        </div>
      </Section>

      <div className="mt-12 grid gap-10 lg:grid-cols-[1fr_360px]">
        <Section title="Ads for this product" count={pm.ads.length || undefined}>
          {pm.ads.length === 0 ? (
            <p className="rounded-[20px] border border-dashed border-line-strong p-6 text-[13.5px] text-muted">No ads point to this product.</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-[20px] border border-line bg-paper">
              {pm.ads.map((a) => {
                const ratio = a.spend30dMinor > 0 ? a.revenue30dMinor / a.spend30dMinor : 0;
                const losing = a.status === "active" && a.spend30dMinor > 0 && ratio < 1;
                return (
                  <li key={a.id} className="flex items-center gap-4 px-5 py-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-panel text-ink-soft">
                      <Megaphone size={17} strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-[14.5px]">
                        <PlatformIcon platform={a.platform} size={18} />
                        <span className="truncate">{a.name}</span>
                      </p>
                      <div className="mt-2 flex items-center gap-3 text-[12px] text-muted">
                        <Meter value={ratio} max={6} segments={18} height={5} tone={losing ? "bad" : undefined} className="w-32" label="Return on ad spend" />
                        <span className="readout text-[12px] text-ink">{ratio.toFixed(1)}×</span>
                        <span className="truncate">
                          {whole(a.spend30dMinor)} brought {whole(a.revenue30dMinor)}
                        </span>
                      </div>
                    </div>
                    <span className="flex shrink-0 items-center gap-1.5 text-[12.5px] text-muted">
                      <Led state={a.status === "active" ? "on" : "off"} />
                      {a.status === "active" ? "Running" : "Paused"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
        <Section title="Your costs">
          <div className="rounded-[20px] border border-line bg-paper p-5">
            <p className="mb-4 text-[13px] text-muted">Profit is only right if these are. They apply on every platform.</p>
            <CostForm
              productId={pm.product.id}
              unitCost={toMajor(pm.product.unitCostMinor, cur)}
              deliveryCost={toMajor(pm.product.deliveryCostMinor, cur)}
              currency={cur}
            />
          </div>
        </Section>
      </div>
    </div>
  );
}
