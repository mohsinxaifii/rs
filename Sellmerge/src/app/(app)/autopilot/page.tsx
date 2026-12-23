import { and, desc, eq } from "drizzle-orm";
import {
  ArrowUpDown,
  Bot,
  Clock,
  Hand,
  Megaphone,
  PackageX,
  Power,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { AutopilotToggle } from "@/components/autopilot-toggle";
import { Led, Readout, Screen, Section } from "@/components/console";
import { CountUp } from "@/components/count-up";
import { HowItWorks } from "@/components/how-it-works";
import { PageHeader, timeAgo } from "@/components/ui";
import { db, schema } from "@/db";
import { requireCtx } from "@/lib/auth";
import { AUTOPILOT_RULES, ensureAutopilotRules, previewAutopilot, type AutopilotKind } from "@/lib/autopilot";

const JOB: Record<AutopilotKind, { icon: LucideIcon; name: string; purpose: string; unit: [string, string] }> = {
  pause_losing_ads: {
    icon: Megaphone,
    name: "Pause losing ads",
    purpose: "Stops ads that cost more than they earn.",
    unit: ["ad", "ads"],
  },
  pause_ads_low_stock: {
    icon: PackageX,
    name: "Pause ads on low stock",
    purpose: "Stops ads on products about to sell out.",
    unit: ["ad", "ads"],
  },
  raise_to_margin: {
    icon: Tag,
    name: "Hold my margin",
    purpose: "Raises prices that slip under your margin.",
    unit: ["price", "prices"],
  },
};

const PLAN_STATE: Record<string, { word: string; led: "on" | "off" | "bad"; blink?: boolean }> = {
  pending: { word: "Waiting for you", led: "off", blink: true },
  running: { word: "Running", led: "on", blink: true },
  done: { word: "Done", led: "on" },
  partial: { word: "Partly done", led: "bad" },
  failed: { word: "Failed", led: "bad" },
  rejected: { word: "Rejected", led: "off" },
};

export default async function AutopilotPage() {
  const ctx = await requireCtx();
  await ensureAutopilotRules(ctx.business.id);
  const [rules, [limits], plans, preview] = await Promise.all([
    db.select().from(schema.autopilotRules).where(eq(schema.autopilotRules.businessId, ctx.business.id)),
    db.select().from(schema.businessRules).where(eq(schema.businessRules.businessId, ctx.business.id)),
    db
      .select()
      .from(schema.plans)
      .where(and(eq(schema.plans.businessId, ctx.business.id), eq(schema.plans.source, "autopilot")))
      .orderBy(desc(schema.plans.createdAt))
      .limit(12),
    previewAutopilot(ctx.business.id, ctx.business.currency),
  ]);
  const byKind = new Map(rules.map((r) => [r.kind, r]));
  const kindOfRule = new Map(rules.map((r) => [r.id, r.kind as AutopilotKind]));
  const on = rules.filter((r) => r.enabled);
  const lastRun = on
    .map((r) => r.lastRunAt)
    .filter((d): d is Date => !!d)
    .sort((a, b) => b.getTime() - a.getTime())[0];
  const minMargin = (limits?.minMarginBps ?? 2000) / 100;
  const maxMove = (limits?.maxPriceChangeBps ?? 1500) / 100;

  return (
    <>
      <PageHeader
        icon={Bot}
        title="Autopilot"
        purpose="Let Sellmerge fix routine problems on its own, inside your rules."
        action={
          <Link href="/settings#rules" className="btn-outline h-10">
            <SlidersHorizontal size={15} /> Your rules
          </Link>
        }
      >
        <HowItWorks
          id="autopilot"
          steps={[
            { icon: <Power size={16} />, text: "Switch on a job below" },
            { icon: <Clock size={16} />, text: "It checks your business every 5 minutes" },
            { icon: <ShieldCheck size={16} />, text: "Safe fixes run, anything else waits for you" },
          ]}
        />
      </PageHeader>

      <Screen
        label="Jobs"
        action={
          <span className="flex items-center gap-2 text-[11.5px] text-screen-muted">
            <Led state={on.length ? "on" : "off"} blink={on.length > 0} />
            {on.length ? `Running, checked ${timeAgo(lastRun ?? null)}` : "All jobs off"}
          </span>
        }
      >
        <div className="grid divide-y divide-[#1f1f1f] md:grid-cols-3 md:divide-x md:divide-y-0">
          {AUTOPILOT_RULES.map((def) => {
            const job = JOB[def.kind];
            const r = byKind.get(def.kind);
            const enabled = r?.enabled ?? false;
            const now = preview[def.kind];
            const done = r?.actionsTaken ?? 0;
            const Icon = job.icon;
            return (
              <div key={def.kind} className="flex flex-col p-5 pt-6">
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors ${
                      enabled ? "border-ink bg-ink text-canvas" : "border-line-strong text-ink-soft"
                    }`}
                  >
                    <Icon size={19} strokeWidth={1.75} />
                  </span>
                  <AutopilotToggle kind={def.kind} enabled={enabled} label={job.name} />
                </div>
                <p className="font-display mt-5 text-[19px] leading-tight">{job.name}</p>
                <p className="mt-1 text-[13px] text-muted">{job.purpose}</p>

                <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[#1f1f1f] pt-5">
                  <Readout
                    label="To fix now"
                    size="md"
                    tone={now.count > 0 ? "bad" : undefined}
                    value={<CountUp value={now.count} />}
                    note={now.count ? job.unit[now.count === 1 ? 0 : 1] : "All clear"}
                  />
                  <Readout
                    label="Fixed so far"
                    size="md"
                    value={<CountUp value={done} />}
                    note={done ? job.unit[done === 1 ? 0 : 1] : "None yet"}
                  />
                </div>
                <p className="mt-4 min-h-[2.5em] text-[12.5px] leading-snug text-screen-soft">
                  {now.first
                    ? enabled
                      ? `Fixing next: ${now.first}.`
                      : `Switch on to fix: ${now.first}.`
                    : enabled
                      ? "Watching. Nothing to fix right now."
                      : "Nothing to fix right now."}
                </p>
              </div>
            );
          })}
        </div>
      </Screen>

      <div className="mt-12 grid gap-10 lg:grid-cols-[1fr_320px]">
        <Section title="What Autopilot did" count={plans.length || undefined}>
          {plans.length === 0 ? (
            <div className="flex items-center gap-4 rounded-2xl border border-dashed border-line-strong px-5 py-6">
              <span className="screen flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
                <Bot size={17} strokeWidth={1.6} />
              </span>
              <p className="text-[14px] text-muted">Nothing yet. Switch on a job and its first check runs straight away.</p>
            </div>
          ) : (
            <ol className="module divide-y divide-line overflow-hidden">
              {plans.map((p) => {
                const kind = p.autopilotRuleId ? kindOfRule.get(p.autopilotRuleId) : undefined;
                const def = AUTOPILOT_RULES.find((d) => d.kind === kind);
                let text = p.summary.replace(/^Autopilot: /, "");
                if (def && text.startsWith(`${def.title}. `)) text = text.slice(def.title.length + 2);
                text = text.replace(/\.$/, "");
                const st = PLAN_STATE[p.status] ?? { word: p.status, led: "off" as const };
                const Icon = kind ? JOB[kind].icon : Bot;
                return (
                  <li key={p.id}>
                    <Link href={`/plans/${p.id}`} className="flex items-start gap-4 px-4 py-3.5 transition-colors hover:bg-panel">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line-strong text-ink-soft">
                        <Icon size={15} strokeWidth={1.75} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 text-[14px]">{text}</span>
                        <span className="mt-1 block text-[12.5px] text-muted">
                          {kind ? JOB[kind].name : "Autopilot"}, {timeAgo(p.createdAt)}
                        </span>
                      </span>
                      <span className="mt-1 flex shrink-0 items-center gap-2 text-[12.5px] text-ink-soft">
                        <Led state={st.led} blink={st.blink} />
                        {st.word}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </Section>

        <Section title="Your rules">
          <div className="module p-5">
            <ul className="space-y-5">
              <Limit icon={ShieldCheck} label="Lowest margin" value={`${minMargin}%`} />
              <Limit icon={ArrowUpDown} label="Largest price change" value={`${maxMove}%`} />
              <Limit icon={Clock} label="Checks" value="Every 5 min" />
            </ul>
            <p className="mt-6 flex gap-2.5 border-t border-line pt-4 text-[13px] text-muted">
              <Hand size={15} className="mt-0.5 shrink-0 text-ink-soft" />
              A fix that would break a rule waits for your approval.
            </p>
            <Link href="/settings#rules" className="btn-outline mt-5 w-full">
              Change rules
            </Link>
          </div>
        </Section>
      </div>
    </>
  );
}

function Limit({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <li className="flex items-center gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line-strong text-ink-soft">
        <Icon size={15} strokeWidth={1.75} />
      </span>
      <span className="flex-1 text-[13.5px] text-ink-soft">{label}</span>
      <span className="readout text-[18px]">{value}</span>
    </li>
  );
}
