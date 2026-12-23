"use client";

import { X } from "lucide-react";
import { useSyncExternalStore } from "react";

/*
 * Three steps that explain a page to someone seeing it for the first time.
 * Hidden for good once dismissed. Rendered only in the browser, so people who
 * dismissed it never see it flash.
 */

const KEY = (id: string) => `sm-hiw-${id}`;
const listeners = new Set<() => void>();
function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function HowItWorks({
  id,
  steps,
}: {
  id: string;
  steps: { icon: React.ReactNode; text: string }[];
}) {
  const hidden = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(KEY(id)) === "1";
      } catch {
        return false;
      }
    },
    () => true,
  );
  if (hidden) return null;
  return (
    <div className="animate-fade mt-6 flex flex-wrap items-stretch gap-2 sm:flex-nowrap">
      {steps.map((s, i) => (
        <div key={s.text} className="flex min-w-0 flex-1 basis-40 items-center gap-3 rounded-xl border border-dashed border-line-strong px-3.5 py-3">
          <span className="readout flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] text-canvas">
            {i + 1}
          </span>
          <span className="shrink-0 text-ink-soft">{s.icon}</span>
          <span className="min-w-0 text-[13.5px] leading-snug text-ink">{s.text}</span>
        </div>
      ))}
      <button
        type="button"
        className="btn-ghost h-auto shrink-0 px-3 text-[13px]"
        onClick={() => {
          try {
            localStorage.setItem(KEY(id), "1");
          } catch {}
          listeners.forEach((l) => l());
        }}
        aria-label="Hide these steps"
        title="Hide these steps"
      >
        <X size={15} />
        <span className="sm:hidden">Got it</span>
      </button>
    </div>
  );
}
