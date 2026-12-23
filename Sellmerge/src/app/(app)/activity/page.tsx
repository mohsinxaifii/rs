import { desc, eq } from "drizzle-orm";
import { History } from "lucide-react";
import Link from "next/link";
import { ActivityFeed, type FeedCategory, type FeedItem } from "@/components/activity-feed";
import { Led, Readout, Screen, Section } from "@/components/console";
import { CountUp } from "@/components/count-up";
import { PageHeader, timeAgo } from "@/components/ui";
import { db, schema } from "@/db";
import { requireCtx } from "@/lib/auth";
import { AUTOPILOT_RULES } from "@/lib/autopilot";
import { platformInfo } from "@/lib/platforms/registry";

function describe(event: string, d: Record<string, unknown>): { text: string; category: FeedCategory; bad?: boolean } {
  const platform = typeof d.platform === "string" ? platformInfo(d.platform).name : "";
  const rule = AUTOPILOT_RULES.find((r) => r.kind === d.rule)?.title ?? "a rule";
  switch (event) {
    case "account.created":
      return { text: "Account created", category: "settings" };
    case "business.created":
      return { text: `Business added: ${String(d.name ?? "")}`, category: "settings" };
    case "connection.added":
      return {
        text: `Connected ${platform} (${d.mode === "demo" ? "demo data" : String(d.accountLabel ?? "live")})`,
        category: "platform",
      };
    case "onboarding.demo_connected": {
      const n = Array.isArray(d.platforms) ? d.platforms.length : 0;
      return {
        text: n ? `Connected demo data on ${n} platform${n === 1 ? "" : "s"}` : "Ran the first scan of your business",
        category: "platform",
      };
    }
    case "connection.removed":
      return { text: `Disconnected ${platform}`, category: "platform" };
    case "connection.synced":
      return { text: `Synced ${platform}: ${d.listings} listings, ${d.ads} ads`, category: "platform" };
    case "plan.proposed":
      return { text: `Proposed: ${String(d.summary ?? "").replace(/^Autopilot: /, "")}`, category: "plan" };
    case "plan.edited":
      return { text: "Plan edited", category: "plan" };
    case "plan.approved":
      return { text: `Plan approved, ${d.actions} change${d.actions === 1 ? "" : "s"} queued`, category: "plan" };
    case "plan.rejected":
      return { text: "Plan rejected", category: "plan" };
    case "action.done":
      return { text: String(d.label ?? "Change made"), category: "change" };
    case "action.failed":
      return { text: `Failed: ${d.label} (${d.error})`, category: "change", bad: true };
    case "action.skipped":
      return { text: `Skipped: ${d.reason}`, category: "change" };
    case "autopilot.enabled":
      return { text: `Turned on: ${rule}`, category: "autopilot" };
    case "autopilot.disabled":
      return { text: `Turned off: ${rule}`, category: "autopilot" };
    case "autopilot.needs_approval":
      return { text: `${rule} found something that needs your yes`, category: "autopilot" };
    case "product.costs_updated":
      return { text: "Product costs updated", category: "settings" };
    case "rules.updated":
      return { text: "Your rules were updated", category: "settings" };
    default:
      return { text: event, category: "settings" };
  }
}

export default async function ActivityPage() {
  const ctx = await requireCtx();
  const tz = ctx.business.timezone;
  const [rows, plans] = await Promise.all([
    db
      .select({ log: schema.auditLog, user: schema.users.name })
      .from(schema.auditLog)
      .leftJoin(schema.users, eq(schema.users.id, schema.auditLog.actorUserId))
      .where(eq(schema.auditLog.businessId, ctx.business.id))
      .orderBy(desc(schema.auditLog.id))
      .limit(200),
    db
      .select()
      .from(schema.plans)
      .where(eq(schema.plans.businessId, ctx.business.id))
      .orderBy(desc(schema.plans.createdAt))
      .limit(10),
  ]);

  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const dayName = new Intl.DateTimeFormat("en", { timeZone: tz, weekday: "long", day: "numeric", month: "long" });
  const shortDay = new Intl.DateTimeFormat("en", { timeZone: tz, day: "numeric", month: "short" });
  const clock = new Intl.DateTimeFormat("en", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });
  const now = new Date();
  const today = dayKey.format(now);
  const yesterday = dayKey.format(new Date(now.getTime() - 86_400_000));
  const label = (d: Date) => {
    const k = dayKey.format(d);
    return k === today ? "Today" : k === yesterday ? "Yesterday" : dayName.format(d);
  };

  const items: FeedItem[] = rows.map(({ log, user }) => {
    const d = describe(log.event, log.detail);
    const fromAutopilot = log.event.startsWith("autopilot.") || log.detail.by === "autopilot";
    const actor: FeedItem["actor"] =
      log.actorType === "user" ? "user" : log.actorType === "ai" ? "ai" : fromAutopilot ? "autopilot" : "system";
    const planId = typeof log.detail.planId === "string" ? log.detail.planId : null;
    return {
      id: log.id,
      day: label(log.createdAt),
      time: clock.format(log.createdAt),
      iso: log.createdAt.toISOString(),
      category: d.category,
      text: d.text,
      bad: d.bad,
      actor,
      actorName:
        actor === "user" ? (user ?? "A team member") : actor === "ai" ? "Sellmerge AI" : actor === "autopilot" ? "Autopilot" : "Sellmerge",
      platform: typeof log.detail.platform === "string" ? log.detail.platform : undefined,
      href: planId ? `/plans/${planId}` : undefined,
    };
  });

  const weekAgo = now.getTime() - 7 * 86_400_000;
  const week = rows.filter((r) => r.log.createdAt.getTime() >= weekAgo);
  const count = (event: string) => week.filter((r) => r.log.event === event).length;
  const done = count("action.done");
  const failed = count("action.failed");

  // Two weeks of activity, one cell per day: brighter means busier.
  const strip = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now.getTime() - (13 - i) * 86_400_000);
    const k = dayKey.format(d);
    const dayRows = rows.filter((r) => dayKey.format(r.log.createdAt) === k);
    return {
      key: k,
      name: i === 13 ? "Today" : shortDay.format(d),
      events: dayRows.length,
      changes: dayRows.filter((r) => r.log.event === "action.done").length,
    };
  });
  const busiest = Math.max(1, ...strip.map((s) => s.events));

  return (
    <>
      <PageHeader icon={History} title="Activity" purpose="Every change, plan and connection, with who did it and when." />

      <Screen label="Last 7 days">
        <div className="grid grid-cols-2 gap-x-6 gap-y-7 px-5 pb-6 pt-5 md:grid-cols-4">
          <Readout label="Changes made" size="lg" value={<CountUp value={done} />} note="On your platforms" />
          <Readout label="Plans approved" size="lg" value={<CountUp value={count("plan.approved")} />} note="By you or Autopilot" />
          <Readout label="Plans suggested" size="lg" value={<CountUp value={count("plan.proposed")} />} note="By Sellmerge AI" />
          <Readout
            label="Changes failed"
            size="lg"
            tone={failed ? "bad" : undefined}
            value={<CountUp value={failed} />}
            note={failed ? "See below" : "None"}
          />
        </div>
        <div className="border-t border-[#1f1f1f] px-5 pb-5 pt-4">
          <p className="mb-3 text-[12.5px] text-screen-muted">Last 14 days, brighter is busier</p>
          <div className="flex gap-[5px]" role="img" aria-label="Events per day over the last 14 days">
            {strip.map((s) => (
              <span
                key={s.key}
                title={`${s.name}: ${s.events} event${s.events === 1 ? "" : "s"}, ${s.changes} change${s.changes === 1 ? "" : "s"}`}
                className="seg h-9 flex-1"
                data-on={s.events ? "" : undefined}
                style={s.events ? { opacity: 0.25 + 0.75 * (s.events / busiest) } : undefined}
              />
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[12px] text-screen-muted">
            <span>{strip[0].name}</span>
            <span>Today</span>
          </div>
        </div>
      </Screen>

      <div className="mt-12 grid gap-10 xl:grid-cols-[1fr_340px]">
        <ActivityFeed items={items} />

        <Section title="Plans" count={plans.length || undefined}>
          {plans.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line-strong p-5 text-[14px] text-muted">
              No plans yet. Ask Sellmerge to change something and its plan shows up here.
            </p>
          ) : (
            <ol className="module divide-y divide-line overflow-hidden">
              {plans.map((p) => {
                const st = PLAN_STATE[p.status] ?? PLAN_STATE.pending;
                return (
                  <li key={p.id}>
                    <Link href={`/plans/${p.id}`} className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-panel">
                      <span className="mt-[7px]">
                        <Led state={st.led} blink={st.blink} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[14px]">{p.summary.replace(/^Autopilot: /, "")}</span>
                        <span className="mt-1 block text-[12.5px] text-muted">
                          {st.word}, {p.source === "autopilot" ? "Autopilot" : "AI chat"}, {timeAgo(p.createdAt)}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </Section>
      </div>
    </>
  );
}

const PLAN_STATE: Record<string, { word: string; led: "on" | "off" | "bad"; blink?: boolean }> = {
  pending: { word: "Waiting for you", led: "off", blink: true },
  approved: { word: "Queued", led: "on", blink: true },
  running: { word: "Running", led: "on", blink: true },
  done: { word: "Done", led: "on" },
  partial: { word: "Partly done", led: "bad" },
  failed: { word: "Failed", led: "bad" },
  rejected: { word: "Rejected", led: "off" },
};
