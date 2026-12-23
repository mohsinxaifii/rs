"use client";

import { Check, ClipboardCheck, LockKeyhole } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PlatformIcon } from "./platform-icon";
import type { PlanDTO } from "@/lib/plan-dto";
import { platformInfo } from "@/lib/platforms/registry";

const ACTIVE = ["queued", "running", "pending"];

function splitLabel(label: string) {
  const i = label.indexOf(": ");
  if (i < 0) return { target: "", change: label };
  const change = label.slice(i + 2);
  return { target: label.slice(0, i), change: change.charAt(0).toUpperCase() + change.slice(1) };
}

/** One change while it runs: a meter that fills as the platform confirms it. */
function TaskRow({ a }: { a: PlanDTO["actions"][number] }) {
  const { target, change } = splitLabel(a.label);
  const statusText: Record<string, string> = {
    pending: "Waiting",
    queued: "Queued",
    running: "Running",
    done: "Done",
    failed: "Failed",
    skipped: "Skipped",
  };
  const pct = a.status === "done" ? 100 : a.status === "queued" ? 0 : a.progress;
  const segs = 20;
  const lit = Math.round((pct / 100) * segs);
  return (
    <div className="rounded-[14px] border border-line bg-paper p-3.5">
      <div className="flex items-center gap-2.5">
        <PlatformIcon platform={a.platform} size={22} />
        <span className="min-w-0 flex-1 truncate text-[13.5px]">
          <span className="text-ink">{change}</span>
          {target && <span className="text-muted"> {target}</span>}
        </span>
        <span className={`flex shrink-0 items-center gap-1.5 text-[12px] ${a.status === "failed" ? "text-bad" : "text-muted"}`}>
          <span
            className="led"
            data-state={a.status === "done" ? "on" : a.status === "failed" ? "bad" : "off"}
            data-blink={a.status === "running" ? "" : undefined}
          />
          {statusText[a.status]}
        </span>
      </div>
      {a.status !== "pending" && a.status !== "skipped" && (
        <span className="mt-3 flex h-1.5 gap-[2px]" aria-hidden>
          {Array.from({ length: segs }, (_, i) => (
            <span key={i} className="seg flex-1" data-on={i < lit ? (a.status === "failed" ? "bad" : "") : undefined} />
          ))}
        </span>
      )}
      {a.error && <p className={`mt-2 text-xs ${a.status === "failed" ? "text-bad" : "text-muted"}`}>{a.error}</p>}
    </div>
  );
}

export function PlanCard({ initial }: { initial: PlanDTO }) {
  const [plan, setPlan] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, { value?: number; remove?: boolean }>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // While the plan runs, follow its progress.
  useEffect(() => {
    if (plan.status !== "running") return;
    const t = setInterval(async () => {
      const res = await fetch(`/api/plans/${plan.id}`);
      if (res.ok) setPlan(await res.json());
    }, 700);
    return () => clearInterval(t);
  }, [plan.status, plan.id]);

  async function call(path: string, init?: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/plans/${plan.id}${path}`, init);
      const body = await res.json();
      if (!res.ok) setError(body.error ?? "Something went wrong");
      else {
        setPlan(body);
        return true;
      }
    } finally {
      setBusy(false);
    }
    return false;
  }

  async function saveEdits() {
    const edits = Object.entries(draft).map(([actionId, e]) => ({ actionId, ...e }));
    if (edits.length === 0) return setEditing(false);
    if (
      await call("", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ edits }),
      })
    ) {
      setDraft({});
      setEditing(false);
    }
  }

  const blocked = plan.actions.filter((a) => a.checkStatus === "blocked").length;
  const warnings = plan.actions.filter((a) => a.checkStatus === "warning").length;
  const platforms = new Set(plan.actions.map((a) => a.platform)).size;
  const pending = plan.status === "pending";
  const finished = !ACTIVE.includes(plan.status);

  const CHECK = {
    safe: { led: "on" as const, text: "Within your rules" },
    warning: { led: "off" as const, text: "Check this" },
    blocked: { led: "bad" as const, text: "Blocked by your rules" },
  };

  return (
    <div className="mt-4 overflow-hidden rounded-[20px] border border-line bg-paper">
      <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] ${pending ? "bg-ink text-canvas" : "bg-panel text-ink-soft"}`}>
          <ClipboardCheck size={16} strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] font-medium">
            {pending
              ? "Plan ready for your approval"
              : plan.status === "running"
                ? "Running on every platform"
                : plan.status === "done"
                  ? "Done everywhere"
                  : plan.status === "partial"
                    ? "Finished, with some problems"
                    : plan.status === "rejected"
                      ? "Rejected"
                      : "Failed"}
          </p>
          <p className="mt-0.5 flex items-center gap-2 text-[12.5px] text-muted">
            <span className="flex gap-1">
              {[...new Set(plan.actions.map((a) => a.platform))].map((p) => (
                <PlatformIcon key={p} platform={p} size={16} />
              ))}
            </span>
            {plan.actions.length} change{plan.actions.length === 1 ? "" : "s"} on {platforms} platform{platforms === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      {pending && (
        <ul className="divide-y divide-line">
          {plan.actions.map((a) => {
            const d = draft[a.id];
            const removed = d?.remove;
            const { target, change } = splitLabel(a.label);
            const check = CHECK[a.checkStatus as keyof typeof CHECK] ?? CHECK.safe;
            return (
              <li key={a.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 ${removed ? "opacity-40" : ""}`}>
                <PlatformIcon platform={a.platform} size={26} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] text-ink">{change}</p>
                  <p className="truncate text-[12.5px] text-muted">
                    {target || platformInfo(a.platform).name}
                    {a.checkNote && (
                      <span className={a.checkStatus === "blocked" ? "text-bad" : "text-ink-soft"}>. {a.checkNote}</span>
                    )}
                  </p>
                </div>
                {editing ? (
                  <div className="flex items-center gap-2">
                    {a.value !== null && (
                      <input
                        type="number"
                        step={a.type === "set_stock" ? 1 : 0.01}
                        min={0}
                        className="input h-9 w-24"
                        defaultValue={a.value}
                        aria-label={`New value for ${a.label}`}
                        onChange={(e) => setDraft((s) => ({ ...s, [a.id]: { ...s[a.id], value: Number(e.target.value) } }))}
                      />
                    )}
                    <button
                      type="button"
                      className="btn-ghost h-9 px-2.5 text-xs"
                      onClick={() => setDraft((s) => ({ ...s, [a.id]: { ...s[a.id], remove: !removed } }))}
                    >
                      {removed ? "Keep" : "Remove"}
                    </button>
                  </div>
                ) : (
                  <span className={`flex shrink-0 items-center gap-1.5 text-[12px] ${a.checkStatus === "blocked" ? "text-bad" : "text-muted"}`}>
                    <span className="led" data-state={check.led} />
                    {check.text}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {pending && (
        <div className="border-t border-line px-4 py-4">
          {(blocked > 0 || warnings > 0) && !editing && (
            <p className="mb-3 text-[13px]">
              {blocked > 0 && <span className="font-medium text-bad">{blocked} blocked by your rules and won&apos;t run. </span>}
              {warnings > 0 && <span className="text-ink-soft">{warnings} to double-check.</span>}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {editing ? (
              <>
                <button className="btn-primary h-10" disabled={busy} onClick={saveEdits}>
                  Save changes
                </button>
                <button
                  className="btn-outline h-10"
                  disabled={busy}
                  onClick={() => {
                    setDraft({});
                    setEditing(false);
                  }}
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  className="btn-primary h-10"
                  disabled={busy || blocked === plan.actions.length}
                  onClick={async () => {
                    if (await call("/approve", { method: "POST" })) toast.success("Approved. Running on every platform now.");
                  }}
                >
                  <Check size={15} strokeWidth={2.25} />
                  {busy ? "Starting" : "Approve and run"}
                </button>
                <button className="btn-outline h-10" disabled={busy} onClick={() => setEditing(true)}>
                  Edit
                </button>
                <button className="btn-ghost ml-auto h-10 text-[13px]" disabled={busy} onClick={() => call("/reject", { method: "POST" })}>
                  Reject
                </button>
              </>
            )}
          </div>
          {!editing && (
            <p className="mt-3 flex items-center gap-1.5 text-[12px] text-muted">
              <LockKeyhole size={12} /> Nothing changes until you approve. Every change is logged.
            </p>
          )}
        </div>
      )}

      {!pending && plan.status !== "rejected" && (
        <div className="grid gap-2 p-3 sm:grid-cols-2">
          {plan.actions.map((a) => (
            <TaskRow key={a.id} a={a} />
          ))}
        </div>
      )}
      {plan.status === "rejected" && <p className="px-4 py-3.5 text-[13px] text-muted">Nothing was changed.</p>}
      {finished && plan.status !== "rejected" && plan.status !== "pending" && (
        <p className="px-4 pb-3.5 text-[12px] text-muted">Logged in Activity.</p>
      )}
      {error && (
        <p className="px-4 pb-3.5 text-sm text-bad" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
