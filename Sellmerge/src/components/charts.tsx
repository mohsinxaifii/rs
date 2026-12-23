"use client";

import { useId, useState } from "react";
import { formatMoney } from "@/lib/money";

/** Tiny trend line for tables and KPI tiles. */
export function Sparkline({
  values,
  className = "h-8 w-24",
  color = "currentColor",
}: {
  values: number[];
  className?: string;
  color?: string;
}) {
  const id = useId();
  if (values.length < 2) return <div className={className} />;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const w = 100;
  const h = 30;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - ((v - min) / (max - min || 1)) * (h - 2) - 1]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.18" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line}L${w},${h}L0,${h}Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export type Series = { key: string; label: string; color: string; values: number[] };

/**
 * Stacked area chart of daily values with a hover readout. Kept dependency-free:
 * one SVG, one hover line.
 */
export function StackedArea({
  days,
  series,
  currency,
  unitLabel = "units",
  height = 220,
}: {
  days: string[];
  series: Series[];
  /** Values are minor units of this currency; without it they are counts of `unitLabel`. */
  currency?: string;
  unitLabel?: string;
  height?: number;
}) {
  const format = (v: number) => (currency ? formatMoney(v, currency) : `${v.toLocaleString("en")} ${unitLabel}`);
  const [hover, setHover] = useState<number | null>(null);
  const n = days.length;
  const totals = days.map((_, i) => series.reduce((a, s) => a + (s.values[i] ?? 0), 0));
  const max = Math.max(...totals, 1) * 1.1;
  const W = 1000;
  const H = height;
  const x = (i: number) => (n <= 1 ? 0 : (i / (n - 1)) * W);
  const y = (v: number) => H - (v / max) * H;

  const stacks: { s: Series; top: number[]; bottom: number[] }[] = [];
  const acc = days.map(() => 0);
  for (const s of series) {
    const bottom = [...acc];
    s.values.forEach((v, i) => (acc[i] += v));
    stacks.push({ s, top: [...acc], bottom });
  }
  const area = (top: number[], bottom: number[]) =>
    top.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("") +
    bottom
      .map((v, i) => [i, v] as const)
      .reverse()
      .map(([i, v]) => `L${x(i).toFixed(1)},${y(v).toFixed(1)}`)
      .join("") +
    "Z";

  const fmtDay = (d: string) =>
    new Date(d + "T00:00:00Z").toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" });
  const ticks = [0, Math.floor(n / 3), Math.floor((2 * n) / 3), n - 1];

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="w-full"
        style={{ height: H }}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setHover(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
        }}
        role="img"
        aria-label="Daily sales by platform"
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="var(--line)" vectorEffect="non-scaling-stroke" />
        ))}
        {stacks.map(({ s, top, bottom }) => (
          <path key={s.key} d={area(top, bottom)} fill={s.color} fillOpacity="0.82" />
        ))}
        {hover !== null && (
          <line
            x1={x(hover)}
            x2={x(hover)}
            y1="0"
            y2={H}
            stroke="var(--ink)"
            strokeOpacity="0.5"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <div className="mt-2 flex justify-between text-xs text-muted">
        {ticks.map((t) => (
          <span key={t}>{days[t] ? fmtDay(days[t]) : ""}</span>
        ))}
      </div>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-44 rounded-lg border border-line bg-paper p-3 text-xs shadow-lg"
          style={{
            left: `${(hover / Math.max(1, n - 1)) * 100}%`,
            transform: `translateX(${hover > n / 2 ? "calc(-100% - 12px)" : "12px"})`,
          }}
        >
          <p className="mb-1.5 font-medium text-ink">{fmtDay(days[hover])}</p>
          {[...series].reverse().map((s) => (
            <p key={s.key} className="flex items-center justify-between gap-4 text-ink-soft">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="num">{format(s.values[hover] ?? 0)}</span>
            </p>
          ))}
          <p className="mt-1.5 flex justify-between border-t border-line pt-1.5 font-medium text-ink">
            <span>Total</span>
            <span className="num">{format(totals[hover])}</span>
          </p>
        </div>
      )}
    </div>
  );
}

/** One quiet line: daily totals with a soft fill and a hover readout. */
export function TrendChart({
  days,
  values,
  currency,
  height = 180,
}: {
  days: string[];
  values: number[];
  currency: string;
  height?: number;
}) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const n = values.length;
  const max = Math.max(...values, 1) * 1.08;
  const W = 1000;
  const H = height;
  const x = (i: number) => (n <= 1 ? 0 : (i / (n - 1)) * W);
  const y = (v: number) => H - (v / max) * H;
  // A 7-day average reads better than raw daily noise.
  const smooth = values.map((_, i) => {
    const w = values.slice(Math.max(0, i - 6), i + 1);
    return w.reduce((a, b) => a + b, 0) / w.length;
  });
  const line = smooth.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const fmtDay = (d: string) =>
    new Date(d + "T00:00:00Z").toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="w-full"
        style={{ height: H }}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setHover(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))));
        }}
        role="img"
        aria-label="Daily sales, 7-day average"
      >
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--ink)" stopOpacity="0.12" />
            <stop offset="1" stopColor="var(--ink)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[n - 30, n - 60].map((i) =>
          i > 0 ? (
            <line key={i} x1={x(i)} x2={x(i)} y1="0" y2={H} stroke="var(--line)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
          ) : null,
        )}
        <path d={`${line}L${W},${H}L0,${H}Z`} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke="var(--ink)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} stroke="var(--muted)" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      <div className="mt-2 flex justify-between text-xs text-muted">
        <span>{days[0] && fmtDay(days[0])}</span>
        <span>{days[n - 1] && fmtDay(days[n - 1])}</span>
      </div>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 rounded-lg border border-line-strong bg-panel px-3 py-2 text-xs shadow-xl"
          style={{
            left: `${(hover / Math.max(1, n - 1)) * 100}%`,
            transform: `translateX(${hover > n / 2 ? "calc(-100% - 10px)" : "10px"})`,
          }}
        >
          <p className="text-muted">{fmtDay(days[hover])}</p>
          <p className="num mt-0.5 text-sm font-medium text-ink">{formatMoney(values[hover], currency)}</p>
        </div>
      )}
    </div>
  );
}

/**
 * Daily sales as columns of LED segments, like a level meter. Columns light up
 * left to right when the page loads; hovering a column reads out that day.
 */
export function Spectrum({
  days,
  values,
  currency,
  unitLabel = "sold",
  rows = 12,
  height = 132,
}: {
  days: string[];
  values: number[];
  /** Values are minor units of this currency; without it they are counts. */
  currency?: string;
  unitLabel?: string;
  rows?: number;
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const n = values.length;
  const max = Math.max(...values, 1);
  const colW = 7;
  const gap = 3;
  const W = n * (colW + gap) - gap;
  const rowH = height / rows;
  const segH = rowH - 3;
  const fmtDay = (d: string) =>
    new Date(d + "T00:00:00Z").toLocaleDateString("en", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${height}`}
        preserveAspectRatio="none"
        className="block w-full"
        style={{ height }}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setHover(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n))));
        }}
        role="img"
        aria-label={`Daily sales for the last ${n} days`}
      >
        {values.map((v, i) => {
          const lit = v > 0 ? Math.max(1, Math.round((v / max) * rows)) : 0;
          const x = i * (colW + gap);
          return (
            <g key={i} opacity={hover === null || hover === i ? 1 : 0.55}>
              {Array.from({ length: rows }, (_, r) => (
                <rect
                  key={r}
                  x={x}
                  y={height - (r + 1) * rowH + 1.5}
                  width={colW}
                  height={segH}
                  rx={1.2}
                  className={r < lit - 1 ? "sv-on" : r === lit - 1 ? "sv-peak" : "sv-off"}
                  style={r < lit ? { animationDelay: `${150 + i * 9 + r * 12}ms` } : undefined}
                />
              ))}
            </g>
          );
        })}
      </svg>
      <div className="mt-3 flex justify-between text-[12px] text-muted">
        <span>{days[0] && fmtDay(days[0])}</span>
        <span>{days[n - 1] && fmtDay(days[n - 1])}</span>
      </div>
      {hover !== null && (
        <div
          className="pointer-events-none absolute -top-2 z-10 rounded-lg border border-line-strong bg-panel px-3 py-2 text-xs shadow-xl"
          style={{
            left: `${((hover + 0.5) / Math.max(1, n)) * 100}%`,
            transform: `translateX(${hover > n / 2 ? "calc(-100% - 10px)" : "10px"})`,
          }}
        >
          <p className="text-muted">{fmtDay(days[hover])}</p>
          <p className="readout mt-1 text-[15px] text-ink">
            {currency ? formatMoney(values[hover], currency, { round: true }) : `${values[hover].toLocaleString("en")} ${unitLabel}`}
          </p>
        </div>
      )}
    </div>
  );
}
