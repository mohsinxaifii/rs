import { Check } from "lucide-react";
import Link from "next/link";
import { PLANS, PRICE_CURRENCY, type PlanId } from "@/lib/billing";
import { formatMoney } from "@/lib/money";

const PAID: PlanId[] = ["starter", "growth", "agency"];

/** The three paid plans, with the one most sellers need marked. */
export function PlanCards() {
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      {PAID.map((id) => {
        const p = PLANS[id];
        const featured = id === "growth";
        const price = formatMoney(p.priceMinor ?? 0, PRICE_CURRENCY, { round: true }).replace(/^[A-Z]{3}\s?/, "");
        return (
          <section
            key={id}
            aria-labelledby={`plan-${id}`}
            className={`flex flex-col rounded-[22px] border p-6 ${featured ? "border-ink bg-paper" : "border-line bg-paper"}`}
          >
            <div className="flex h-7 items-center justify-between gap-3">
              <h3 id={`plan-${id}`} className="font-display text-[20px] leading-none">
                {p.name}
              </h3>
              {featured && <span className="chip border-ink text-ink">Recommended</span>}
            </div>
            <p className="mt-2 text-[13.5px] lg:min-h-[2lh] leading-snug text-muted">{p.audience}</p>
            <p className="mt-6 flex items-baseline gap-1.5">
              <span className="text-[13px] text-muted">{PRICE_CURRENCY}</span>
              <span className="readout text-[44px]">{price}</span>
              <span className="text-[13.5px] text-muted">a month</span>
            </p>
            <ul className="mt-6 flex-1 space-y-2.5">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2.5 text-[14px] text-ink-soft">
                  <Check size={16} className="mt-0.5 shrink-0 text-ink" aria-hidden /> {f}
                </li>
              ))}
            </ul>
            <Link href="/signup" className={`${featured ? "btn-primary" : "btn-outline"} mt-7 h-11 w-full`}>
              Start free trial
            </Link>
          </section>
        );
      })}
    </div>
  );
}
