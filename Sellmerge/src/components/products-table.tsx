"use client";

import { ArrowDown, ArrowUp, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Sparkline } from "./charts";
import { PlatformIcon, PlatformStack } from "./platform-icon";
import { ProductMark } from "./product-mark";

export type ProductRow = {
  id: string;
  name: string;
  sku: string;
  platforms: string[];
  stock: number;
  soldPerDay: number;
  runsOutInDays: number | null;
  revenue30d: number;
  revenueLabel: string;
  profitPerUnitLabel: string;
  marginPct: number;
  spark: number[];
};

type SortKey = "revenue30d" | "marginPct" | "runsOutInDays" | "name";

/** Stock as days left: one segment per two days, up to a month. Red only when sold out. */
function StockMeter({ days, out }: { days: number | null; out: boolean }) {
  const segs = 15;
  const lit = days === null ? segs : Math.max(days > 0 ? 1 : 0, Math.min(segs, Math.round(days / 2)));
  return (
    <span className="flex h-1.5 w-28 gap-[2px]" aria-hidden>
      {Array.from({ length: segs }, (_, i) => (
        <span key={i} className="seg flex-1" data-on={i < lit ? "" : undefined} />
      ))}
      {out && <span className="sr-only">Sold out</span>}
    </span>
  );
}

/** Margin against the seller's rule: the red tick is the rule. */
function MarginMeter({ pct, rule }: { pct: number; rule: number }) {
  const max = 60;
  const segs = 15;
  const lit = Math.max(0, Math.min(segs, Math.round((pct / max) * segs)));
  return (
    <span className="relative flex h-1.5 w-28 gap-[2px]" aria-hidden>
      {Array.from({ length: segs }, (_, i) => (
        <span key={i} className="seg flex-1" data-on={i < lit ? (pct < rule ? "bad" : "") : undefined} />
      ))}
      <span className="absolute -top-1 -bottom-1 w-[2px] rounded-full bg-muted" style={{ left: `${(rule / max) * 100}%` }} />
    </span>
  );
}

export function ProductsTable(props: {
  rows: ProductRow[];
  platforms: { id: string; name: string }[];
  minMarginPct: number;
  lowStockDays: number;
}) {
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "low" | "margin">("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "revenue30d", dir: -1 });

  const isLow = (r: ProductRow) => r.runsOutInDays !== null && r.runsOutInDays < props.lowStockDays;
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return props.rows
      .filter((r) => !q || r.name.toLowerCase().includes(q) || r.sku.toLowerCase().includes(q))
      .filter((r) => !platform || r.platforms.includes(platform))
      .filter((r) =>
        filter === "low"
          ? r.runsOutInDays !== null && r.runsOutInDays < props.lowStockDays
          : filter === "margin"
            ? r.marginPct < props.minMarginPct
            : true,
      )
      .sort((a, b) => {
        const av = a[sort.key] ?? Infinity;
        const bv = b[sort.key] ?? Infinity;
        return (typeof av === "string" ? av.localeCompare(bv as string) : (av as number) - (bv as number)) * sort.dir;
      });
  }, [props, query, platform, filter, sort]);

  const lowCount = props.rows.filter(isLow).length;
  const marginCount = props.rows.filter((r) => r.marginPct < props.minMarginPct).length;

  const th = (k: SortKey, children: React.ReactNode, className = "") => (
    <th key={k} className={`px-4 py-3 font-normal ${className}`}>
      <button
        className={`inline-flex items-center gap-1 hover:text-ink ${sort.key === k ? "text-ink" : ""}`}
        onClick={() =>
          setSort((s) => ({ key: k, dir: s.key === k ? (-s.dir as 1 | -1) : k === "name" || k === "runsOutInDays" ? 1 : -1 }))
        }
      >
        {children}
        {sort.key === k && (sort.dir === 1 ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
      </button>
    </th>
  );
  const seg = (active: boolean) =>
    `flex h-8 items-center gap-1.5 rounded-[9px] px-3 text-[13px] transition-colors ${active ? "bg-ink text-canvas" : "text-ink-soft hover:text-ink"}`;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="relative w-full max-w-[260px]">
          <Search size={15} className="absolute left-3 top-3 text-muted" />
          <input className="input h-10 pl-9" placeholder="Search name or SKU" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="flex items-center gap-0.5 rounded-[12px] border border-line p-1" role="group" aria-label="Show">
          <button className={seg(filter === "all")} onClick={() => setFilter("all")}>
            All <span className="readout text-[11px] opacity-70">{props.rows.length}</span>
          </button>
          <button className={seg(filter === "low")} onClick={() => setFilter("low")}>
            Selling out <span className="readout text-[11px] opacity-70">{lowCount}</span>
          </button>
          <button className={seg(filter === "margin")} onClick={() => setFilter("margin")}>
            Under margin <span className="readout text-[11px] opacity-70">{marginCount}</span>
          </button>
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Platform">
          {props.platforms.map((p) => (
            <button
              key={p.id}
              title={`Only ${p.name}`}
              aria-pressed={platform === p.id}
              className={`rounded-[10px] p-1 transition-opacity ${platform === p.id ? "ring-2 ring-ink" : platform ? "opacity-35 hover:opacity-80" : "hover:opacity-80"}`}
              onClick={() => setPlatform(platform === p.id ? null : p.id)}
            >
              <PlatformIcon platform={p.id} size={26} />
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-[22px] border border-line bg-paper">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b border-line text-left text-[12.5px] text-muted">
            <tr>
              {th("name", "Product")}
              {th("revenue30d", "Sales, 30 days")}
              {th("runsOutInDays", "Stock")}
              {th("marginPct", "Margin")}
              <th className="w-10" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-muted">
                  No products match.
                </td>
              </tr>
            )}
            {rows.map((r) => {
              const low = isLow(r);
              return (
                <tr key={r.id} className="group relative transition-colors hover:bg-panel/60">
                  <td className="px-4 py-3.5">
                    <Link href={`/products/${r.id}`} className="flex items-center gap-3.5 after:absolute after:inset-0">
                      <ProductMark name={r.name} size={42} />
                      <span className="min-w-0">
                        <span className="block truncate text-[14.5px] font-medium text-ink">{r.name}</span>
                        <span className="mt-1 flex items-center gap-2 text-[12px] text-muted">
                          <PlatformStack platforms={r.platforms} size={17} />
                          {r.sku}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="flex items-center gap-4">
                      <Sparkline values={r.spark} className="h-8 w-20 text-ink-soft" />
                      <span className="readout text-[15px]">{r.revenueLabel}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <StockMeter days={r.runsOutInDays} out={r.stock <= 0} />
                    <span className={`mt-2 block text-[12.5px] ${r.stock <= 0 ? "text-bad" : low ? "font-medium text-ink" : "text-muted"}`}>
                      {r.stock <= 0
                        ? "Sold out"
                        : r.runsOutInDays === null
                          ? `${r.stock} left`
                          : `${Math.floor(r.runsOutInDays)} days left, ${r.stock} units`}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <MarginMeter pct={r.marginPct} rule={props.minMarginPct} />
                    <span className={`readout mt-2 block text-[13px] ${r.marginPct < props.minMarginPct ? "text-bad" : "text-ink"}`}>
                      {r.marginPct.toFixed(0)}%
                    </span>
                  </td>
                  <td className="pr-4 text-muted">
                    <ChevronRight size={16} className="transition-transform group-hover:translate-x-0.5" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
