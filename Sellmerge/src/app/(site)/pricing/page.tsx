import { ArrowRight, Check, Minus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Led } from "@/components/console";
import { Faq } from "@/components/site/faq";
import { PlanCards } from "@/components/site/plan-cards";
import { PLANS, PRICE_CURRENCY } from "@/lib/billing";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = {
  title: "Pricing: Sellmerge",
  description: `14 days free, then one monthly price: Starter ${PRICE_CURRENCY} 179, Growth ${PRICE_CURRENCY} 479, Agency ${PRICE_CURRENCY} 1,279. No fees per order or per platform.`,
  openGraph: { title: "Sellmerge pricing", description: "14 days free, then one monthly price. No fees per order or per platform." },
};

const price = (id: "starter" | "growth" | "agency") => ({
  currency: PRICE_CURRENCY,
  amount: formatMoney(PLANS[id].priceMinor ?? 0, PRICE_CURRENCY, { round: true }).replace(/^[A-Z]{3}\s?/, ""),
});

type Cell = boolean | string | { currency: string; amount: string };
const ROWS: { label: string; cells: [Cell, Cell, Cell] }[] = [
  { label: "Price a month", cells: [price("starter"), price("growth"), price("agency")] },
  { label: "Businesses", cells: ["1", "1", "Up to 25"] },
  { label: "Platforms for each business", cells: ["Up to 2", "All 6", "All 6"] },
  { label: "Merged products and real profit", cells: [true, true, true] },
  { label: "Leak alerts and a daily report", cells: [true, true, true] },
  { label: "Ask Sellmerge about your business", cells: [true, true, true] },
  { label: "Activity log of every change", cells: [true, true, true] },
  { label: "Changes on your platforms from one request", cells: [false, true, true] },
  { label: "Autopilot jobs", cells: [false, true, true] },
  { label: "Team access", cells: [false, false, true] },
];

const BILLING_FAQ = [
  {
    q: "Is there a free trial?",
    a: "Yes. 14 days with everything in Growth. It starts on demo data, and you can connect your platforms whenever you like.",
  },
  {
    q: "What happens when the trial ends?",
    a: "Pick a plan to keep making changes. Your data stays, and you can still look around until you do.",
  },
  { q: "Do you charge per order or per platform?", a: "No. One monthly price for your plan, however much you sell." },
  { q: "Is there a contract?", a: "No. Plans are monthly." },
  { q: "Is the AI included?", a: "Yes. Every plan includes a monthly AI allowance." },
];

const WRAP = "mx-auto max-w-[1160px] px-5 sm:px-8";

export default function PricingPage() {
  return (
    <>
      <section className={`${WRAP} pt-14 sm:pt-20`}>
        <h1 className="font-display max-w-[18ch] text-balance text-[40px] leading-[1.03] tracking-[-0.03em] sm:text-[56px]">
          14 days free, then one monthly price.
        </h1>
        <p className="mt-6 max-w-[58ch] text-[16.5px] leading-relaxed text-ink-soft sm:text-[17.5px]">
          Every plan includes merged products, real profit and the Sellmerge AI. Prices are in {PRICE_CURRENCY}, with no fees
          per order or per platform.
        </p>

        <div className="screen mt-10 flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:gap-5 sm:px-6">
          <p className="flex min-w-0 flex-1 items-center gap-3 text-[14.5px] text-screen-ink">
            <span className="flex shrink-0">
              <Led />
            </span>
            Free trial: everything in Growth for 14 days, starting on demo data.
          </p>
          <Link href="/signup" className="btn-primary h-11 px-5 sm:shrink-0">
            Start free trial <ArrowRight size={16} />
          </Link>
        </div>

        <div className="mt-4">
          <PlanCards />
        </div>
      </section>

      <section aria-labelledby="compare" className={`${WRAP} py-20 sm:py-28`}>
        <h2 id="compare" className="font-display text-[30px] leading-tight sm:text-[38px]">
          Compare plans
        </h2>
        <div className="relative mt-8 overflow-x-auto rounded-[22px] border border-line bg-paper">
          <table className="w-full table-fixed text-left text-[13px] sm:text-[14px]">
            <caption className="sr-only">What each Sellmerge plan includes</caption>
            <colgroup>
              <col className="w-[40%]" />
              <col />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="py-4 pl-4 pr-2 font-normal text-muted sm:px-5">
                  <span className="sr-only">Feature</span>
                </th>
                {(["starter", "growth", "agency"] as const).map((id) => (
                  <th key={id} scope="col" className="px-2 py-4 text-[14px] font-medium sm:px-5 sm:font-display sm:text-[16px]">
                    {PLANS[id].name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {ROWS.map((r) => (
                <tr key={r.label}>
                  <th scope="row" className="py-3.5 pl-4 pr-2 font-normal text-ink-soft sm:px-5">
                    {r.label}
                  </th>
                  {r.cells.map((c, i) => (
                    <td key={i} className="px-2 py-3.5 sm:px-5">
                      {c === true ? (
                        <>
                          <Check size={16} aria-hidden />
                          <span className="sr-only">Included</span>
                        </>
                      ) : c === false ? (
                        <>
                          <Minus size={16} className="text-muted" aria-hidden />
                          <span className="sr-only">Not included</span>
                        </>
                      ) : typeof c === "object" ? (
                        <span className="readout text-[15px]">
                          <span className="block text-[11px] tracking-normal text-muted sm:mr-1 sm:inline">{c.currency}</span>
                          {c.amount}
                        </span>
                      ) : (
                        c
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-[13px] text-muted">Every plan includes a monthly AI allowance.</p>
      </section>

      <section aria-labelledby="billing" className={`${WRAP} pb-20 sm:pb-28`}>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-16">
          <h2 id="billing" className="font-display text-[30px] leading-tight sm:text-[38px]">
            Billing questions
          </h2>
          <Faq items={BILLING_FAQ} />
        </div>
      </section>

      <section className={`${WRAP} pb-20 sm:pb-28`}>
        <div className="rounded-[30px] border border-line bg-paper p-2 sm:p-2.5">
          <div className="screen flex flex-col items-start gap-6 rounded-[22px] px-6 py-12 sm:px-12 sm:py-14 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="font-display text-balance text-[30px] leading-[1.06] text-screen-ink sm:text-[42px]">
                Try every feature for 14 days.
              </h2>
              <p className="mt-4 text-[16px] text-screen-soft">Pick a plan when the trial ends.</p>
            </div>
            <Link href="/signup" className="btn-primary h-12 shrink-0 px-6 text-[15px]">
              Start free trial <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
