"use client";

import { Check } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { PlatformIcon } from "./platform-icon";

/*
 * What Sellmerge does, played on a screen in about ten seconds:
 * platforms connect, it finds money leaking, you ask for a fix, it's done
 * everywhere. Loops. Shows the finished state when motion is reduced.
 */

const PLATFORMS = ["shopify", "amazon", "noon", "woocommerce", "meta_ads", "google_ads"];
const ASK = "Pause the losing ads and lift the Noon price to my margin.";
const LEAK = 3284;
const LOOP_MS = 11000;

const REDUCED = "(prefers-reduced-motion: reduce)";
export function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(REDUCED);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

export function DemoScreen() {
  const reduced = useReducedMotion();
  const [t, setT] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const t0 = performance.now();
    const id = setInterval(() => setT((performance.now() - t0) % LOOP_MS), 50);
    return () => clearInterval(id);
  }, [reduced]);

  const final = reduced;
  const at = (ms: number) => final || t >= ms;
  const connected = final ? PLATFORMS.length : Math.min(PLATFORMS.length, Math.floor(t / 260));
  const leakP = final ? 1 : Math.min(1, Math.max(0, (t - 1900) / 1100));
  const leak = Math.round(LEAK * (1 - Math.pow(1 - leakP, 3)));
  const typed = final ? ASK.length : Math.max(0, Math.min(ASK.length, Math.floor((t - 3900) / 38)));
  const working = at(6500) && !at(7600);
  const done = at(7600);

  return (
    <div className="screen overflow-hidden rounded-[20px] p-5 sm:p-6" aria-label="Sellmerge connects your platforms, finds money leaking and fixes it everywhere once you approve.">
      <div className="flex items-center justify-between">
        <div className="flex gap-1.5">
          {PLATFORMS.map((p, i) => (
            <span key={p} className={`transition-all duration-300 ${i < connected ? "opacity-100" : "opacity-25 grayscale"}`}>
              <PlatformIcon platform={p} size={26} />
            </span>
          ))}
        </div>
        <span className="flex items-center gap-1.5 text-[11.5px] text-screen-muted">
          <span className="led" data-state={connected === PLATFORMS.length ? "on" : "off"} />
          {connected === PLATFORMS.length ? "In sync" : "Connecting"}
        </span>
      </div>

      <p className="mt-7 text-[12.5px] text-screen-muted">Found leaking each month</p>
      <p className={`readout mt-2 text-[46px] ${leak ? "text-bad" : "text-screen-muted"}`}>
        <span className="mr-[0.22em] align-[0.42em] text-[0.42em] opacity-60">AED</span>
        {leak.toLocaleString("en")}
      </p>
      <div className="mt-4 flex h-2 gap-[3px]" aria-hidden>
        {Array.from({ length: 28 }, (_, i) => (
          <span key={i} className="seg flex-1" data-on={i < Math.round(leakP * 17) ? "bad" : undefined} />
        ))}
      </div>

      <div className="mt-7 min-h-[52px] rounded-xl border border-screen-line bg-[#0c0c0c] px-3.5 py-3 text-[13.5px] leading-snug">
        {typed > 0 ? (
          <span className="text-screen-ink">
            {ASK.slice(0, typed)}
            {typed < ASK.length && <span className="caret" />}
          </span>
        ) : (
          <span className="text-screen-muted">
            Tell Sellmerge what to do<span className="caret" />
          </span>
        )}
      </div>

      <div className="mt-3 flex h-9 items-center justify-between text-[13px]">
        <span className={`transition-opacity duration-300 ${at(5300) ? "text-screen-soft opacity-100" : "opacity-0"}`}>
          3 changes on 2 platforms
        </span>
        <span
          className={`flex h-8 items-center gap-1.5 rounded-lg px-3 font-medium transition-all duration-300 ${
            done ? "bg-screen-ink text-black" : working ? "bg-screen-ink/80 text-black" : at(5300) ? "border border-[#3a3a3a] text-screen-ink" : "opacity-0"
          }`}
        >
          {done ? (
            <>
              <Check size={14} strokeWidth={2.5} /> Done everywhere
            </>
          ) : working ? (
            "Running…"
          ) : (
            "Approve"
          )}
        </span>
      </div>
    </div>
  );
}
