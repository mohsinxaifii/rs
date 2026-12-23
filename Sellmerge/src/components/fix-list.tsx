"use client";

import {
  ArrowRight,
  CircleDollarSign,
  Hourglass,
  Link2Off,
  Megaphone,
  PackageX,
  Scale,
  Tag,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useAssistant } from "./assistant";

export type FindingView = {
  key: string;
  kind: string;
  severity: "high" | "medium" | "low";
  title: string;
  detail: string;
  impact: string | null;
  productId?: string;
  prompt: string;
};

const ICON: Record<string, LucideIcon> = {
  out_of_stock: PackageX,
  low_stock: Hourglass,
  ad_losing_money: Megaphone,
  below_margin: Tag,
  price_mismatch: Scale,
  missing_cost: CircleDollarSign,
  unmatched: Link2Off,
};

/** Problems ranked by urgency and money at stake, each one a click away from a fix. */
export function FixList({ findings }: { findings: FindingView[] }) {
  const { open } = useAssistant();
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper">
      {findings.map((f) => {
        const Icon = ICON[f.kind] ?? CircleDollarSign;
        return (
          <li key={f.key} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-panel/50">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${f.impact ? "border-bad/30 bg-bad-soft text-bad" : "border-line-strong bg-panel text-ink-soft"}`}
            >
              <Icon size={16} strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] text-ink">
                {f.productId ? (
                  <Link href={`/products/${f.productId}`} className="hover:underline">
                    {f.title}
                  </Link>
                ) : (
                  f.title
                )}
              </p>
              <p className="mt-0.5 truncate text-[13px] text-muted">{f.detail}</p>
            </div>
            {f.impact && <span className="num shrink-0 text-[13px] font-medium text-bad">−{f.impact}/mo</span>}
            <button
              className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-[13px] text-ink-soft transition-all group-hover:border-ink group-hover:bg-ink group-hover:text-canvas"
              onClick={() => open({ prompt: f.prompt, send: true })}
            >
              Fix <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
