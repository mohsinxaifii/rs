"use client";

import {
  AlertTriangle,
  Bot,
  Check,
  ChevronRight,
  ClipboardList,
  Plug,
  Settings2,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { PlatformIcon } from "./platform-icon";

export type FeedCategory = "change" | "plan" | "platform" | "autopilot" | "settings";

export type FeedItem = {
  id: number;
  day: string;
  time: string;
  iso: string;
  category: FeedCategory;
  text: string;
  actor: "user" | "ai" | "autopilot" | "system";
  actorName: string;
  platform?: string;
  bad?: boolean;
  href?: string;
};

const CAT: Record<FeedCategory, { label: string; icon: LucideIcon }> = {
  change: { label: "Changes", icon: Check },
  plan: { label: "Plans", icon: ClipboardList },
  platform: { label: "Platforms", icon: Plug },
  autopilot: { label: "Autopilot", icon: Bot },
  settings: { label: "Settings", icon: Settings2 },
};

/** The log itself: grouped by day, filterable by what kind of thing happened. */
export function ActivityFeed({ items }: { items: FeedItem[] }) {
  const [filter, setFilter] = useState<FeedCategory | "all">("all");
  const counts = useMemo(() => {
    const c: Partial<Record<FeedCategory, number>> = {};
    for (const i of items) c[i.category] = (c[i.category] ?? 0) + 1;
    return c;
  }, [items]);
  const shown = filter === "all" ? items : items.filter((i) => i.category === filter);
  const days: { day: string; items: FeedItem[] }[] = [];
  for (const i of shown) {
    const last = days[days.length - 1];
    if (last?.day === i.day) last.items.push(i);
    else days.push({ day: i.day, items: [i] });
  }
  const seg = (active: boolean) =>
    `flex h-8 items-center gap-1.5 rounded-[9px] px-3 text-[13px] transition-colors ${active ? "bg-ink text-canvas" : "text-ink-soft hover:text-ink"}`;

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-[15px] font-semibold tracking-[-0.01em]">Log</h2>
        <div className="flex flex-wrap items-center gap-0.5 rounded-[12px] border border-line p-1" role="group" aria-label="Show">
          <button type="button" aria-pressed={filter === "all"} className={seg(filter === "all")} onClick={() => setFilter("all")}>
            All <span className="readout text-[11px] opacity-70">{items.length}</span>
          </button>
          {(Object.keys(CAT) as FeedCategory[])
            .filter((k) => counts[k])
            .map((k) => (
              <button key={k} type="button" aria-pressed={filter === k} className={seg(filter === k)} onClick={() => setFilter(k)}>
                {CAT[k].label} <span className="readout text-[11px] opacity-70">{counts[k]}</span>
              </button>
            ))}
        </div>
      </div>

      {days.length === 0 && (
        <p className="rounded-2xl border border-dashed border-line-strong p-8 text-center text-[14px] text-muted">
          Nothing here yet. Everything Sellmerge does will be written down here.
        </p>
      )}

      <div className="space-y-8">
        {days.map((d) => (
          <div key={d.day}>
            <h3 className="mb-2.5 flex items-baseline gap-2 text-[13.5px]">
              <span className="font-display">{d.day}</span>
              <span className="text-muted">{d.items.length}</span>
            </h3>
            <ol className="module divide-y divide-line overflow-hidden">
              {d.items.map((i) => (
                <Row key={i.id} item={i} />
              ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}

function Row({ item: i }: { item: FeedItem }) {
  const Icon = i.bad ? AlertTriangle : CAT[i.category].icon;
  const live = i.category === "change" && !i.bad;
  const body = (
    <>
      <time className="readout w-10 shrink-0 pt-[7px] text-[12px] text-muted" dateTime={i.iso} title={i.iso}>
        {i.time}
      </time>
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
          i.bad ? "border-bad/40 text-bad" : live ? "border-ink bg-ink text-canvas" : "border-line-strong text-ink-soft"
        }`}
        aria-hidden
      >
        <Icon size={15} strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1 pt-[5px]">
        <span className={`block text-[14px] leading-snug ${i.bad ? "text-bad" : "text-ink"}`}>{i.text}</span>
        <span className="mt-1.5 flex items-center gap-2 text-[12.5px] text-muted">
          <Actor actor={i.actor} name={i.actorName} />
          {i.platform && <PlatformIcon platform={i.platform} size={16} />}
        </span>
      </span>
      {i.href && <ChevronRight size={15} className="mt-2 shrink-0 text-muted" aria-hidden />}
    </>
  );
  const cls = "flex items-start gap-3.5 px-4 py-3";
  return (
    <li>
      {i.href ? (
        <Link href={i.href} className={`${cls} transition-colors hover:bg-panel`}>
          {body}
        </Link>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

function Actor({ actor, name }: { actor: FeedItem["actor"]; name: string }) {
  const Icon = actor === "ai" ? Sparkles : actor === "autopilot" ? Bot : null;
  return (
    <span className="inline-flex items-center gap-1.5">
      {Icon ? (
        <Icon size={12} />
      ) : actor === "user" ? (
        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-ink text-[9px] font-semibold text-canvas">
          {name.charAt(0).toUpperCase()}
        </span>
      ) : null}
      {name}
    </span>
  );
}
