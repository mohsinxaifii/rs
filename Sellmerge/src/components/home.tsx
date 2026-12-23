"use client";

import {
  ArrowUp,
  Bot,
  Check,
  CircleDollarSign,
  ClipboardCheck,
  Hourglass,
  Link2Off,
  Loader2,
  LockKeyhole,
  Megaphone,
  PackageX,
  Plug,
  Ruler,
  Scale,
  Sparkles,
  Tag,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { useAssistant } from "./assistant";
import { openConnect } from "./connect-sheet";
import { useTypewriter } from "./home-command";
import { PlatformIcon } from "./platform-icon";

/* ---------------- Setup guide ---------------- */

export type SetupStep = {
  key: "connect" | "rules" | "approve" | "autopilot";
  title: string;
  hint: string;
  done: boolean;
  cta: string;
  href?: string;
};

const STEP_ICON: Record<SetupStep["key"], LucideIcon> = {
  connect: Plug,
  rules: Ruler,
  approve: ClipboardCheck,
  autopilot: Bot,
};

const HIDE_KEY = "sm-setup-hidden";
const hideListeners = new Set<() => void>();

/** Four steps that get a new seller from sign-up to Sellmerge working for them. */
export function SetupGuide({ steps }: { steps: SetupStep[] }) {
  const hidden = useSyncExternalStore(
    (cb) => {
      hideListeners.add(cb);
      return () => hideListeners.delete(cb);
    },
    () => {
      try {
        return localStorage.getItem(HIDE_KEY) === "1";
      } catch {
        return false;
      }
    },
    () => true,
  );
  const done = steps.filter((s) => s.done).length;
  if (hidden || done === steps.length) return null;
  const next = steps.find((s) => !s.done)?.key;
  return (
    <section className="animate-fade mb-10 rounded-[22px] border border-line bg-paper p-5 sm:p-6" aria-label="Set up Sellmerge">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="font-display text-[18px]">Get Sellmerge working for you</h2>
        <div className="flex items-center gap-2.5">
          <span className="flex h-2 w-24 gap-[3px]" aria-hidden>
            {steps.map((s) => (
              <span key={s.key} className="seg flex-1" data-on={s.done ? "" : undefined} />
            ))}
          </span>
          <span className="readout text-[12.5px] text-muted">
            {done}/{steps.length}
          </span>
        </div>
        <button
          className="btn-ghost ml-auto h-8 px-2.5 text-[13px]"
          onClick={() => {
            try {
              localStorage.setItem(HIDE_KEY, "1");
            } catch {}
            hideListeners.forEach((l) => l());
          }}
        >
          <X size={14} /> Hide
        </button>
      </div>
      <ol className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => {
          const Icon = STEP_ICON[s.key];
          const isNext = s.key === next;
          const body = (
            <>
              <span className="flex items-center justify-between">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-[11px] ${
                    s.done ? "bg-panel text-muted" : isNext ? "bg-ink text-canvas" : "border border-line-strong text-ink-soft"
                  }`}
                >
                  {s.done ? <Check size={16} strokeWidth={2.25} /> : <Icon size={16} strokeWidth={1.75} />}
                </span>
                <span className="readout text-[12px] text-muted">{i + 1}</span>
              </span>
              <span className={`mt-4 block text-[14.5px] font-medium ${s.done ? "text-muted line-through decoration-1" : "text-ink"}`}>
                {s.title}
              </span>
              <span className="mt-0.5 block text-[12.5px] text-muted">{s.done ? "Done" : s.hint}</span>
              {!s.done && (
                <span className={`mt-4 inline-flex h-8 items-center rounded-[9px] px-3 text-[13px] font-medium ${isNext ? "bg-ink text-canvas" : "border border-line-strong text-ink"}`}>
                  {s.cta}
                </span>
              )}
            </>
          );
          const cls = `block h-full rounded-2xl border p-4 text-left transition-colors ${
            isNext ? "border-ink-soft" : "border-line hover:border-line-strong"
          } ${s.done ? "pointer-events-none" : ""}`;
          return (
            <li key={s.key}>
              {s.key === "connect" ? (
                <button type="button" className={`${cls} w-full`} onClick={() => openConnect()} disabled={s.done}>
                  {body}
                </button>
              ) : (
                <Link href={s.href ?? "#"} className={cls} aria-disabled={s.done}>
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ---------------- Ask box ---------------- */

/** The center of the product: tell it what to do, in plain words. */
export function AskBox({ suggestions }: { suggestions: { label: string; prompt: string }[] }) {
  const { open } = useAssistant();
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const typed = useTypewriter(!text && !focused);
  const submit = (t: string) => {
    if (!t.trim()) return;
    open({ prompt: t.trim(), send: true });
    setText("");
  };
  return (
    <div className="flex h-full flex-col">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
        className="flex flex-1 flex-col rounded-[22px] border border-line-strong bg-paper p-2 transition-colors focus-within:border-ink-soft"
      >
        <div className="relative flex-1">
          {!text && (
            <p className="pointer-events-none absolute inset-x-4 top-3.5 text-[18px] leading-relaxed text-muted" aria-hidden>
              {focused ? "Tell Sellmerge what to do" : typed}
              <span className="caret" />
            </p>
          )}
          <textarea
            value={text}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit(text);
              }
            }}
            rows={3}
            className="relative block h-full min-h-28 w-full resize-none bg-transparent px-4 pt-3.5 text-[18px] leading-relaxed text-ink caret-ink outline-none"
            aria-label="Tell Sellmerge what to do"
          />
        </div>
        <div className="flex items-center justify-between gap-3 px-3 pb-1.5 pt-1">
          <span className="flex items-center gap-1.5 text-[12.5px] text-muted">
            <LockKeyhole size={13} /> Nothing changes until you approve
          </span>
          <button
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-canvas transition-[opacity,transform] active:translate-y-px disabled:opacity-25"
            disabled={!text.trim()}
            aria-label="Send"
          >
            <ArrowUp size={18} />
          </button>
        </div>
      </form>
      {suggestions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <button
              key={s.label}
              onClick={() => submit(s.prompt)}
              title={s.prompt}
              className="chip max-w-full transition-colors hover:border-line-strong hover:text-ink"
            >
              <Sparkles size={12} className="shrink-0 text-muted" />
              <span className="truncate">{s.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- To-do list ---------------- */

export type TodoItem =
  | {
      kind: "plan";
      id: string;
      title: string;
      platforms: string[];
      chips: string[];
      more: number;
      age: string;
      autopilot: boolean;
    }
  | {
      kind: "finding";
      id: string;
      type: string;
      title: string;
      platform?: string;
      impact: string | null;
      productId?: string;
      prompt: string;
    };

const FINDING_ICON: Record<string, LucideIcon> = {
  out_of_stock: PackageX,
  low_stock: Hourglass,
  ad_losing_money: Megaphone,
  below_margin: Tag,
  price_mismatch: Scale,
  missing_cost: CircleDollarSign,
  unmatched: Link2Off,
};

/** One queue for everything that needs the seller: approvals first, then problems by money at stake. */
export function TodoList({ items, initial = 5 }: { items: TodoItem[]; initial?: number }) {
  const { open } = useAssistant();
  const router = useRouter();
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [approved, setApproved] = useState<Set<string>>(new Set());

  async function approve(id: string) {
    setBusy(id);
    try {
      const res = await fetch(`/api/plans/${id}/approve`, { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) toast.error(body.error ?? "Couldn't approve this plan.");
      else {
        setApproved((s) => new Set(s).add(id));
        toast.success("Approved. Running on every platform now.");
        router.refresh();
      }
    } finally {
      setBusy(null);
    }
  }

  const shown = all ? items : items.slice(0, initial);
  return (
    <div>
      <ul className="divide-y divide-line overflow-hidden rounded-[22px] border border-line bg-paper">
        {shown.map((it) => {
          const Icon = it.kind === "plan" ? (it.autopilot ? Bot : ClipboardCheck) : (FINDING_ICON[it.type] ?? CircleDollarSign);
          const hot = it.kind === "finding" && it.impact;
          return (
            <li key={it.id} className="group flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 sm:flex-nowrap sm:px-5">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] ${
                  it.kind === "plan" ? "bg-ink text-canvas" : hot ? "bg-bad-soft text-bad" : "bg-panel text-ink-soft"
                }`}
              >
                <Icon size={17} strokeWidth={1.75} />
              </span>
              <div className="min-w-0 flex-1 basis-48">
                <p className="truncate text-[14.5px] text-ink">
                  {it.kind === "finding" && it.productId ? (
                    <Link href={`/products/${it.productId}`} className="hover:underline">
                      {it.title}
                    </Link>
                  ) : (
                    it.title
                  )}
                </p>
                <div className="mt-1.5 flex min-w-0 items-center gap-2 text-[12.5px] text-muted">
                  {it.kind === "plan" ? (
                    <>
                      <span className="shrink-0 font-medium text-ink-soft">{it.autopilot ? "Autopilot asks" : "Waiting for you"}</span>
                      {it.platforms.map((p) => (
                        <PlatformIcon key={p} platform={p} size={18} />
                      ))}
                      {it.chips.map((c) => (
                        <span key={c} className="truncate rounded-md bg-panel px-1.5 py-0.5 text-ink-soft">
                          {c}
                        </span>
                      ))}
                      {it.more > 0 && <span className="shrink-0">+{it.more}</span>}
                    </>
                  ) : (
                    <>
                      {it.platform && <PlatformIcon platform={it.platform} size={18} />}
                      <span className="truncate">{FINDING_LABEL[it.type] ?? "Needs a look"}</span>
                    </>
                  )}
                </div>
              </div>
              {it.kind === "finding" && it.impact && (
                <span className="shrink-0 text-right">
                  <span className="readout block text-[15px] text-bad">−{it.impact}</span>
                  <span className="block text-[11.5px] text-muted">a month</span>
                </span>
              )}
              <div className="ml-auto flex shrink-0 items-center gap-2">
                {it.kind === "plan" ? (
                  <>
                    <Link href={`/plans/${it.id}`} className="btn-ghost h-9">
                      Review
                    </Link>
                    <button
                      className="btn-primary h-9 min-w-24"
                      disabled={busy !== null || approved.has(it.id)}
                      onClick={() => approve(it.id)}
                    >
                      {busy === it.id ? <Loader2 size={15} className="animate-spin" /> : approved.has(it.id) ? <Check size={15} /> : "Approve"}
                    </button>
                  </>
                ) : (
                  <button
                    className="btn-outline h-9 group-hover:border-ink group-hover:bg-ink group-hover:text-canvas"
                    onClick={() => open({ prompt: it.prompt, send: true })}
                  >
                    <Sparkles size={14} /> Fix
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {items.length > initial && (
        <button className="btn-ghost mt-2 h-9 text-[13px]" onClick={() => setAll((v) => !v)}>
          {all ? "Show less" : `Show all ${items.length}`}
        </button>
      )}
    </div>
  );
}

const FINDING_LABEL: Record<string, string> = {
  out_of_stock: "Out of stock",
  low_stock: "Selling out soon",
  ad_losing_money: "Ad losing money",
  below_margin: "Under your margin rule",
  price_mismatch: "Prices don't match",
  missing_cost: "Cost missing",
  unmatched: "Not matched to a product",
};
