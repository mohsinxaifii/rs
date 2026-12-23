"use client";

import { useEffect, useState } from "react";
import { formatMoney } from "@/lib/money";

/** Counts up to a figure once, when it first appears. */
export function CountUp({
  value,
  currency,
  suffix = "",
  decimals = 0,
  duration = 1100,
  precise = false,
  smallUnit = true,
}: {
  /** Show the currency code small, before the figure, so big figures fit. */
  smallUnit?: boolean;
  /** Show the currency's decimals instead of whole units. */
  precise?: boolean;
  value: number;
  currency?: string;
  suffix?: string;
  decimals?: number;
  duration?: number;
}) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = instant ? 1 : Math.min(1, (t - t0) / duration);
      setShown(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  const text = currency
    ? formatMoney(Math.round(shown), currency, { round: !precise })
    : shown.toLocaleString("en", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const m = currency && smallUnit ? /^([A-Z]{3})\s?(.*)$/.exec(text) : null;
  if (m)
    return (
      <span>
        <span className="mr-[0.22em] align-[0.42em] text-[0.42em] tracking-normal opacity-60">{m[1]}</span>
        {m[2]}
        {suffix}
      </span>
    );
  return (
    <span>
      {text}
      {suffix}
    </span>
  );
}
