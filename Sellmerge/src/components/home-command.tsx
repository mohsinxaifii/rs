"use client";

import { ArrowUp, Bot, Check, Loader2, MessageSquare, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAssistant } from "./assistant";
import { PlatformStack } from "./platform-icon";

const EXAMPLES = [
  "Raise the black mug 5% everywhere and pause its ads until I restock.",
  "Which ads lost money this month?",
  "Match the coaster price on Noon to Shopify.",
  "Move 20 mugs of stock from Shopify to Amazon.",
  "What should I reorder this week?",
];

/** Types example requests into the empty box, so it's obvious what you can ask. */
export function useTypewriter(active: boolean) {
  const [state, setState] = useState({ i: 0, n: 0, hold: 0 });
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => {
      setState((s) => {
        const full = EXAMPLES[s.i];
        if (s.n < full.length) return { ...s, n: s.n + 1 };
        if (s.hold < 45) return { ...s, hold: s.hold + 1 };
        return { i: (s.i + 1) % EXAMPLES.length, n: 0, hold: 0 };
      });
    }, 38);
    return () => clearInterval(t);
  }, [active]);
  return EXAMPLES[state.i].slice(0, state.n);
}

/** The center of the product: tell it what to do, in plain words. */
export function CommandHero({ suggestions }: { suggestions: string[] }) {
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
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
        className="group rounded-2xl border border-line-strong bg-paper/80 p-2 shadow-[0_0_0_6px_color-mix(in_srgb,var(--ink)_3%,transparent)] backdrop-blur transition-colors focus-within:border-ink-soft"
      >
        <div className="relative">
        {!text && (
          <p className="pointer-events-none absolute inset-x-3 top-2.5 text-[17px] leading-relaxed text-muted" aria-hidden>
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
          rows={2}
          className="relative block w-full resize-none bg-transparent px-3 pt-2.5 text-[17px] leading-relaxed text-ink caret-ink outline-none"
          aria-label="Tell Sellmerge what to do"
        />
        </div>
        <div className="flex items-center justify-between gap-3 px-3 pb-1.5 pt-1">
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <Sparkles size={13} /> Runs on every platform at once. Nothing changes until you approve.
          </span>
          <button
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink text-canvas transition-opacity disabled:opacity-25"
            disabled={!text.trim()}
            aria-label="Send"
          >
            <ArrowUp size={17} />
          </button>
        </div>
      </form>
      {suggestions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {suggestions.map((s) => (
            <button
              key={s}
              onClick={() => submit(s)}
              className="flex items-center gap-1.5 rounded-full border border-line px-3.5 py-1.5 text-[13px] text-ink-soft transition-colors hover:border-line-strong hover:text-ink"
            >
              <Sparkles size={12} className="text-muted" />
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export type PendingPlanView = {
  id: string;
  summary: string;
  changes: number;
  platforms: string[];
  labels: string[];
  source: string;
  age: string;
};

/** Plans waiting on the seller: the most important thing on the page when there are any. */
export function PendingPlans({ plans }: { plans: PendingPlanView[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  async function approve(id: string) {
    setBusy(id);
    try {
      const res = await fetch(`/api/plans/${id}/approve`, { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) toast.error(body.error ?? "Couldn't approve this plan.");
      else {
        setDone((s) => new Set(s).add(id));
        toast.success("Approved. Running on every platform now.");
        router.refresh();
      }
    } finally {
      setBusy(null);
    }
  }
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper">
      {plans.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line-strong bg-panel text-ink">
            {p.source === "autopilot" ? <Bot size={16} strokeWidth={1.75} /> : <MessageSquare size={16} strokeWidth={1.75} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] text-ink">{p.summary.replace(/^Autopilot: /, "")}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <PlatformStack platforms={p.platforms} size={20} />
              {p.labels.slice(0, 2).map((l) => (
                <span key={l} className="truncate rounded-md bg-panel px-2 py-0.5 text-xs text-ink-soft">
                  {l}
                </span>
              ))}
              {p.changes > 2 && <span className="text-xs text-muted">+{p.changes - 2} more</span>}
              <span className="text-xs text-muted">{p.age}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href={`/plans/${p.id}`} className="btn-ghost">
              Review
            </Link>
            <button className="btn-primary min-w-24" disabled={busy !== null || done.has(p.id)} onClick={() => approve(p.id)}>
              {busy === p.id ? <Loader2 size={15} className="animate-spin" /> : done.has(p.id) ? <Check size={15} /> : "Approve"}
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
