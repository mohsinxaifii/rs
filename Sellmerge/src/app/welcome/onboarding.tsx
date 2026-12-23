"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { onboardDemo, type OnboardResult } from "@/app/actions/onboarding";
import { Led, Meter } from "@/components/console";
import { CountUp } from "@/components/count-up";
import { Logo } from "@/components/logo";
import { PlatformIcon } from "@/components/platform-icon";

type P = { id: string; name: string; color: string; kind: string };
type Done = Exclude<OnboardResult, { error: string }>;

const KIND_LABEL: Record<string, string> = { store: "Store", marketplace: "Marketplace", ads: "Ads" };
const STEPS = ["Pick platforms", "Scan", "Results"];

/*
 * First run, as one device: the question above, a screen that answers it,
 * and one button under it. Pick platforms, watch the scan, see the leak.
 */
export function Onboarding({ platforms, businessName }: { platforms: P[]; businessName: string }) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [picked, setPicked] = useState<Set<string>>(new Set(platforms.map((p) => p.id)));
  const [result, setResult] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const chosen = platforms.filter((p) => picked.has(p.id));
  const scanLines = [
    ...chosen.map((p) => `Reading ${p.name}`),
    "Matching the same product across platforms",
    "Working out real profit after fees, ads and delivery",
    "Checking stock, prices and ads against your rules",
  ];

  // Reveal the scan steps one by one; finish once the server has answered.
  useEffect(() => {
    if (step !== 2) return;
    const t = setInterval(() => setTick((n) => n + 1), 420);
    return () => clearInterval(t);
  }, [step]);
  useEffect(() => {
    if (step === 2 && result && tick >= scanLines.length) {
      const t = setTimeout(() => setStep(3), 350);
      return () => clearTimeout(t);
    }
  }, [step, result, tick, scanLines.length]);

  async function start() {
    setError(null);
    setTick(0);
    setStep(2);
    const r = await onboardDemo([...picked]);
    if ("error" in r) {
      setError(r.error);
      setStep(1);
    } else setResult(r);
  }

  const heading =
    step === 1
      ? `Where does ${businessName} sell?`
      : step === 2
        ? "Reading your business"
        : result && result.leakCount > 0
          ? "Here's where money is slipping away"
          : "Your business looks healthy";
  const sub =
    step === 1
      ? "Pick your platforms. You start on realistic demo data and can connect your real accounts any time."
      : step === 2
        ? "This takes a few seconds."
        : result
          ? `${result.products} products from ${result.platforms.length} platform${result.platforms.length === 1 ? "" : "s"}, merged into one view.`
          : "";
  const biggest = Math.max(1, ...(result?.top.map((t) => t.impactMinor) ?? [1]));

  return (
    <div className="flex min-h-screen flex-col items-center px-4 py-10 sm:py-14">
      <Logo />
      <ol className="mt-6 flex items-center gap-5 text-[12.5px]" aria-label="Setup steps">
        {STEPS.map((s, i) => (
          <li key={s} className={`flex items-center gap-2 ${i + 1 <= step ? "text-ink" : "text-muted"}`} aria-current={i + 1 === step ? "step" : undefined}>
            <Led state={i + 1 <= step ? "on" : "off"} blink={i + 1 === step && step === 2} />
            {s}
          </li>
        ))}
      </ol>

      <div key={step} className="animate-rise mt-8 w-full max-w-[560px] text-center">
        <h1 className="font-display text-balance text-[28px] leading-tight sm:text-[32px]">{heading}</h1>
        <p className="mx-auto mt-2 max-w-md text-[14.5px] text-muted">{sub}</p>
      </div>

      <div className="mt-8 w-full max-w-[560px] rounded-[28px] border border-line bg-paper p-2.5 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.6)]">
        {step === 1 && (
          <>
            <div className="screen grid grid-cols-2 gap-1.5 p-1.5 sm:grid-cols-3" role="group" aria-label="Your platforms">
              {platforms.map((p) => {
                const on = picked.has(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setPicked((s) => {
                        const n = new Set(s);
                        if (on) n.delete(p.id);
                        else n.add(p.id);
                        return n;
                      })
                    }
                    className={`flex flex-col items-center gap-3 rounded-[14px] border px-3 pb-4 pt-5 transition-colors ${
                      on ? "border-[#2e2e2e] bg-[#111]" : "border-transparent hover:bg-[#0c0c0c]"
                    }`}
                  >
                    <span className={`transition-[filter,opacity] ${on ? "" : "opacity-35 grayscale"}`}>
                      <PlatformIcon platform={p.id} size={44} />
                    </span>
                    <span className="text-[13.5px] font-medium text-screen-ink">{p.name}</span>
                    <span className="flex items-center gap-1.5 text-[11.5px] text-screen-muted">
                      <Led state={on ? "on" : "off"} />
                      {on ? "Selected" : KIND_LABEL[p.kind]}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="px-4 pb-4 pt-5 sm:px-5">
              {error && (
                <p className="mb-4 text-[13px] text-bad" role="alert">
                  {error}
                </p>
              )}
              <button className="btn-primary h-11 w-full" disabled={picked.size === 0} onClick={start}>
                {picked.size === 0
                  ? "Pick at least one platform"
                  : `Start with demo data on ${picked.size} platform${picked.size === 1 ? "" : "s"}`}
                <ArrowRight size={15} />
              </button>
              <Link href="/platforms" className="btn-ghost mt-2 h-10 w-full">
                Connect my real accounts instead
              </Link>
            </div>
          </>
        )}

        {step === 2 && (
          <div className="screen p-5 sm:p-6">
            <div className="flex flex-wrap justify-center gap-3">
              {chosen.map((p, i) => {
                const read = i < tick;
                return (
                  <span key={p.id} className="flex flex-col items-center gap-2">
                    <span className={`transition-[filter,opacity] duration-300 ${read ? "" : "opacity-30 grayscale"}`}>
                      <PlatformIcon platform={p.id} size={40} />
                    </span>
                    <Led state={read ? "on" : "off"} blink={i === tick} />
                  </span>
                );
              })}
            </div>
            <Meter
              value={Math.min(tick, scanLines.length)}
              max={scanLines.length}
              segments={32}
              height={8}
              className="mt-6"
              label="Scan progress"
            />
            <ul className="mt-6 space-y-2.5" aria-live="polite">
              {scanLines.map((line, i) => {
                if (i > tick) return null;
                const done = i < tick && (i < scanLines.length - 1 || !!result);
                return (
                  <li key={line} className="animate-rise flex items-center gap-3 text-[13.5px]">
                    <Led state={done ? "on" : "off"} blink={!done} />
                    <span className={done ? "text-screen-ink" : "text-screen-soft"}>{line}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {step === 3 && result && (
          <>
            <div className="screen p-5 sm:p-6">
              <p className="text-[12.5px] text-screen-muted">Leaking every month</p>
              <p className={`readout mt-3 text-[54px] sm:text-[62px] ${result.leakCount > 0 ? "text-bad" : "text-screen-ink"}`}>
                <CountUp value={result.leakMinor} currency={result.currency} />
              </p>
              <p className="mt-2 text-[13px] text-screen-muted">
                {result.leakCount > 0
                  ? `In ${result.leakCount} place${result.leakCount === 1 ? "" : "s"}. The biggest:`
                  : "Nothing is breaking your rules right now."}
              </p>
              {result.top.length > 0 && (
                <ul className="mt-5 space-y-4 border-t border-[#1f1f1f] pt-5">
                  {result.top.map((t) => (
                    <li key={t.title}>
                      <div className="flex items-baseline justify-between gap-4 text-[13.5px]">
                        <span className="min-w-0 truncate text-screen-ink">{t.title}</span>
                        <span className="readout shrink-0 text-[13px] text-bad">−{t.impact}/mo</span>
                      </div>
                      <Meter value={t.impactMinor} max={biggest} segments={30} height={5} tone="bad" className="mt-2" />
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="px-4 pb-4 pt-5 sm:px-5">
              <button className="btn-primary h-11 w-full" onClick={() => router.push("/overview")}>
                Open my dashboard <ArrowRight size={15} />
              </button>
              <p className="mt-3 text-center text-[12.5px] text-muted">
                Ask Sellmerge to fix any of these. Nothing changes until you approve.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
