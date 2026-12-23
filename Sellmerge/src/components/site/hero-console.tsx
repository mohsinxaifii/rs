"use client";

import { ArrowUp, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Led, Meter } from "@/components/console";
import { useReducedMotion } from "@/components/demo-screen";
import { LogoMark } from "@/components/logo";
import { PlatformIcon } from "@/components/platform-icon";

/*
 * The landing page's one moving part: an example store on the Sellmerge
 * console. Six platforms come online, the leak counts up, a request types
 * itself, the plan is approved and every platform updates. About 13 seconds,
 * then it loops. Pauses off screen. Shows the finished state when motion is reduced.
 */

const LOOP_MS = 13_500;
const ASK = "Raise the black mug 5% everywhere and pause its ads";
const CHANNELS = [
  { id: "shopify", name: "Shopify", level: 9, change: "60 → 63" },
  { id: "amazon", name: "Amazon", level: 11, change: "60 → 63" },
  { id: "noon", name: "Noon", level: 7, change: "60 → 63" },
  { id: "woocommerce", name: "Woo", level: 5, change: "60 → 63" },
  { id: "meta_ads", name: "Meta", level: 8, change: "Ad paused" },
  { id: "google_ads", name: "Google", level: 6, change: "Ad paused" },
];
const LEAKS = [
  { text: "Black mug sells out in 5 days, 2 ads still spending", amount: 1240 },
  { text: "Pour-over ad on Meta costs more than it earns", amount: 1163 },
  { text: "Bamboo coasters under your margin on Noon", amount: 881 },
];
const TOTAL = LEAKS.reduce((a, l) => a + l.amount, 0);
const AFTER = TOTAL - LEAKS[0].amount;
const ROWS = 12;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (p: number) => 1 - Math.pow(1 - p, 3);
const aed = (n: number) => Math.round(n).toLocaleString("en");

export function HeroConsole() {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [t, setT] = useState(0);

  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let shown = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      last = performance.now();
    });
    if (ref.current) io.observe(ref.current);
    const loop = (now: number) => {
      if (visible) acc = (acc + (now - last)) % LOOP_MS;
      last = now;
      if (now - shown > 40) {
        shown = now;
        setT(acc);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [reduced]);

  const end = reduced;
  const at = (ms: number) => end || t >= ms;
  const online = end ? CHANNELS.length : Math.min(CHANNELS.length, Math.floor(t / 230));
  const rising = end ? 1 : ease(clamp((t - 1500) / 1200));
  const typed = end ? ASK.length : Math.max(0, Math.min(ASK.length, Math.floor((t - 3300) / 42)));
  const planned = at(5900);
  const pressed = !end && t >= 7000 && t < 7350;
  const running = at(7250);
  const doneAt = (i: number) => 7800 + i * 380;
  const doneCount = end ? CHANNELS.length : CHANNELS.filter((_, i) => t >= doneAt(i)).length;
  const allDone = doneCount === CHANNELS.length;
  const recovered = end ? 1 : ease(clamp((t - 10_000) / 900));
  const leak = allDone ? TOTAL - (TOTAL - AFTER) * recovered : TOTAL * rising;

  return (
    <div
      ref={ref}
      role="img"
      aria-label={`Example store on Sellmerge: AED ${aed(TOTAL)} a month is leaking across six platforms. The owner asks to raise the black mug 5% everywhere and pause its ads, approves the plan, and all six platforms update.`}
      className="rounded-[30px] border border-line bg-paper p-2 shadow-[0_40px_120px_-50px_rgba(0,0,0,0.75)] sm:p-2.5"
    >
      <div aria-hidden className="screen overflow-hidden rounded-[22px]">
        <div className="flex items-center gap-3 border-b border-[#1f1f1f] px-4 py-3 sm:px-5">
          <LogoMark className="h-5 w-5 text-screen-ink [--logo-stroke:#000]" />
          <span className="text-[12.5px] text-screen-soft">Example store</span>
          <span className="ml-auto flex items-center gap-2 text-[12px] text-screen-muted">
            <Led state={online ? "on" : "off"} />
            {online} of 6 platforms live
          </span>
        </div>

        <div className="grid gap-6 p-4 sm:p-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.25fr)] lg:gap-8">
          <div className="min-w-0">
            <p className="text-[12.5px] text-screen-muted">Leaking each month</p>
            <p className="readout mt-3 text-[46px] text-bad sm:text-[60px]">
              <span className="mr-[0.22em] align-[0.42em] text-[0.4em] tracking-normal opacity-60">AED</span>
              {aed(leak)}
            </p>
            <p className="mt-2 h-5 text-[12.5px] text-screen-soft">
              {allDone && recovered > 0.2 ? `AED ${aed(LEAKS[0].amount)} a month back, from one sentence` : rising > 0 ? "In 3 places" : ""}
            </p>
            <ul className="mt-5 space-y-3.5">
              {LEAKS.map((l, i) => {
                const show = at(1900 + i * 260);
                const fixed = i === 0 && allDone;
                return (
                  <li
                    key={l.text}
                    className={`transition-opacity duration-500 ${show ? (fixed ? "opacity-45" : "opacity-100") : "opacity-0"}`}
                  >
                    <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                      <span className={`min-w-0 text-screen-ink sm:truncate ${fixed ? "line-through decoration-screen-muted" : ""}`}>{l.text}</span>
                      <span className={`readout shrink-0 text-[12px] ${fixed ? "text-screen-muted" : "text-bad"}`}>
                        {fixed ? "Fixed" : `AED ${aed(l.amount)}`}
                      </span>
                    </div>
                    <div className="mt-1.5 flex h-1 gap-[3px]">
                      {Array.from({ length: 28 }, (_, s) => (
                        <span
                          key={s}
                          className="flex-1 rounded-[1px] transition-colors duration-500"
                          style={{
                            background:
                              show && !fixed && s < Math.round((l.amount / LEAKS[0].amount) * 28) ? "var(--bad)" : "var(--seg-off)",
                          }}
                        />
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {CHANNELS.map((c, i) => {
              const on = i < online;
              const done = running && (end || t >= doneAt(i));
              const busy = running && !done;
              const lit = on ? Math.round(c.level * rising) || 1 : 0;
              return (
                <div
                  key={c.id}
                  className={`flex flex-col items-center rounded-[14px] border px-1.5 pb-3 pt-3.5 transition-colors duration-300 ${
                    done ? "border-[#3a3a3a] bg-[#0d0d0d]" : "border-[#1c1c1c]"
                  }`}
                >
                  <span className={`transition-[filter,opacity] duration-300 ${on ? "" : "opacity-25 grayscale"}`}>
                    <PlatformIcon platform={c.id} size={30} />
                  </span>
                  <span className="mt-2 w-full truncate text-center text-[11px] text-screen-soft">{c.name}</span>
                  <span className="mt-3 flex h-[78px] w-4 flex-col-reverse gap-[3px] sm:h-[96px]">
                    {Array.from({ length: ROWS }, (_, r) => (
                      <span
                        key={r}
                        className="flex-1 rounded-[1.5px] transition-colors duration-300"
                        style={{
                          background:
                            r < lit ? (r === lit - 1 ? "var(--screen-ink)" : "color-mix(in srgb, var(--screen-ink) 38%, transparent)") : "var(--seg-off)",
                        }}
                      />
                    ))}
                  </span>
                  <span
                    className={`readout mt-3 h-4 whitespace-nowrap text-[10.5px] transition-opacity duration-300 ${
                      planned ? (done ? "text-screen-ink opacity-100" : "text-screen-muted opacity-100") : "opacity-0"
                    }`}
                  >
                    {c.change}
                  </span>
                  <span className="mt-2 flex items-center gap-1.5 text-[10.5px] text-screen-muted">
                    {done ? <Check size={11} className="text-screen-ink" /> : <Led state={on ? "on" : "off"} blink={busy} />}
                    {done ? "Done" : busy ? "Updating" : on ? "Live" : "Off"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-3 border-t border-[#1f1f1f] px-4 py-3.5 sm:px-5">
          <span className="min-h-[2lh] min-w-0 flex-1 text-[14px] sm:min-h-0 sm:truncate sm:text-[15px]">
            {typed > 0 ? (
              <span className="text-screen-ink">{ASK.slice(0, typed)}</span>
            ) : (
              <span className="text-screen-muted">Tell Sellmerge what to change</span>
            )}
            {!planned && <span className="ml-0.5 inline-block h-[1.05em] w-[2px] translate-y-[3px] animate-[sm-caret_1s_steps(1)_infinite] bg-screen-ink" />}
          </span>
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
              typed === ASK.length ? "bg-screen-ink text-black" : "bg-[#1c1c1c] text-screen-muted"
            }`}
          >
            <ArrowUp size={15} />
          </span>
        </div>
      </div>

      <div aria-hidden className="flex min-h-[64px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 sm:px-4">
        {!planned ? (
          <span className="text-[13px] text-muted">Sellmerge drafts a plan. Nothing changes until you approve it.</span>
        ) : !running ? (
          <>
            <span className="text-[14px] font-medium">6 changes on 6 platforms</span>
            <span className="flex items-center gap-1.5 text-[12.5px] text-ink-soft">
              <Led /> Within your rules
            </span>
            <span
              className={`btn-primary ml-auto h-10 transition-transform ${pressed ? "translate-y-px opacity-80" : ""}`}
            >
              <Check size={15} /> Approve and run
            </span>
          </>
        ) : !allDone ? (
          <>
            <span className="text-[14px] font-medium">Updating 6 platforms</span>
            <Meter value={doneCount} max={CHANNELS.length} segments={24} height={6} className="min-w-[140px] flex-1" />
            <span className="readout text-[12px] text-muted">
              {doneCount}/{CHANNELS.length}
            </span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-2 text-[14px] font-medium">
              <Check size={16} /> Done on 6 platforms
            </span>
            <span className="text-[12.5px] text-muted">Every change is in your activity log.</span>
          </>
        )}
      </div>
    </div>
  );
}
