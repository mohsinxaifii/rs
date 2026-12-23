"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setAutopilot } from "@/app/actions/autopilot";

/** A job's power switch. The word inside always says what state it is in. */
export function AutopilotToggle({ kind, enabled, label }: { kind: string; enabled: boolean; label: string }) {
  const [on, setOn] = useState(enabled);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={pending}
      onClick={() => {
        const next = !on;
        setOn(next);
        start(async () => {
          const r = await setAutopilot(kind, next);
          if (r.error) {
            setOn(!next);
            toast.error(r.error);
          } else toast.success(r.ok);
        });
      }}
      className={`relative flex h-8 w-[68px] shrink-0 items-center rounded-full border transition-colors disabled:opacity-60 ${
        on ? "border-ink bg-ink" : "border-line-strong bg-panel"
      }`}
    >
      <span
        className={`absolute text-[11px] font-semibold transition-opacity ${on ? "left-2.5 text-canvas" : "right-2.5 text-muted"}`}
        aria-hidden
      >
        {on ? "On" : "Off"}
      </span>
      <span
        className={`absolute top-[3px] h-6 w-6 rounded-full transition-transform duration-200 ${
          on ? "translate-x-[39px] bg-canvas" : "translate-x-[3px] bg-ink-soft"
        }`}
        aria-hidden
      />
    </button>
  );
}
