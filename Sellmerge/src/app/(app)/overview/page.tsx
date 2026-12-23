import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { Plug, Sparkles } from "lucide-react";
import { AskButton } from "@/components/assistant";
import { Spectrum } from "@/components/charts";
import { Delta, Meter, Readout, Screen, Section } from "@/components/console";
import { CountUp } from "@/components/count-up";
import { AskBox, SetupGuide, TodoList, type SetupStep, type TodoItem } from "@/components/home";
import { PlatformIcon } from "@/components/platform-icon";
import { EmptyState, timeAgo } from "@/components/ui";
import { db, schema } from "@/db";
import { requireCtx } from "@/lib/auth";
import { loadHistory, periodChange } from "@/lib/history";
import { loadSnapshot } from "@/lib/metrics";
import { formatMoney } from "@/lib/money";
import { platformInfo } from "@/lib/platforms/registry";
import { scan } from "@/lib/scanner";

function greeting(timezone: string): string {
  const hour = Number(
    new Intl.DateTimeFormat("en", { hour: "numeric", hour12: false, timeZone: timezone }).format(new Date()),
  );
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default async function HomePage() {
  const ctx = await requireCtx();
  const bid = ctx.business.id;
  const cur = ctx.business.currency;
  const whole = (m: number) => formatMoney(m, cur, { round: true });
  const firstName = ctx.user.name.split(" ")[0];

  const [snap, history, connections, pending, rulesOn, [rulesSet], [approvedOnce]] = await Promise.all([
    loadSnapshot(bid),
    loadHistory(bid, 90),
    db.select().from(schema.connections).where(eq(schema.connections.businessId, bid)),
    db
      .select()
      .from(schema.plans)
      .where(and(eq(schema.plans.businessId, bid), eq(schema.plans.status, "pending")))
      .orderBy(desc(schema.plans.createdAt))
      .limit(8),
    db
      .select()
      .from(schema.autopilotRules)
      .where(and(eq(schema.autopilotRules.businessId, bid), eq(schema.autopilotRules.enabled, true))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.auditLog)
      .where(and(eq(schema.auditLog.businessId, bid), eq(schema.auditLog.event, "rules.updated"))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.plans)
      .where(and(eq(schema.plans.businessId, bid), isNotNull(schema.plans.approvedAt))),
  ]);

  const today = new Intl.DateTimeFormat("en", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: ctx.business.timezone,
  }).format(new Date());

  if (connections.length === 0) {
    return (
      <>
        <h1 className="font-display mb-8 text-[30px]">
          {greeting(ctx.business.timezone)}, {firstName}.
        </h1>
        <EmptyState
          icon={<Plug size={20} />}
          title="Connect your first platform"
          body="Sellmerge needs one store, marketplace or ad account to learn your business. Demo data works too."
          href="/welcome"
          cta="Set up Sellmerge"
        />
      </>
    );
  }

  const live = connections.some((c) => c.mode === "live");
  const status = live ? "live" : "demo";

  // ---- Setup guide ----
  const steps: SetupStep[] = [
    {
      key: "connect",
      title: "Connect your store",
      hint: live ? "" : "You're looking at demo data",
      done: live,
      cta: "Connect",
    },
    { key: "rules", title: "Set your margin rule", hint: "The floor no price may cross", done: (rulesSet?.n ?? 0) > 0, cta: "Set rules", href: "/settings#rules" },
    { key: "approve", title: "Approve your first fix", hint: "Review it, then one click", done: (approvedOnce?.n ?? 0) > 0, cta: "See fixes", href: "#todo" },
    { key: "autopilot", title: "Switch on Autopilot", hint: "Routine fixes, done for you", done: rulesOn.length > 0, cta: "Open Autopilot", href: "/autopilot" },
  ];

  // ---- To-do: approvals first, then problems ----
  const actions = pending.length
    ? await db
        .select({ planId: schema.planActions.planId, platform: schema.planActions.platform, label: schema.planActions.label })
        .from(schema.planActions)
        .where(inArray(schema.planActions.planId, pending.map((p) => p.id)))
    : [];
  const findings = scan(snap, cur);
  const todo: TodoItem[] = [
    ...pending.map((p): TodoItem => {
      const acts = actions.filter((a) => a.planId === p.id);
      const names = [...new Set(acts.map((a) => a.label.split(": ")[0]))];
      return {
        kind: "plan",
        id: p.id,
        title: names.length === 1 ? names[0] : names.length > 1 ? `${names[0]} and ${names.length - 1} more` : p.summary,
        platforms: [...new Set(acts.map((a) => a.platform))],
        chips: acts.slice(0, 2).map((a) => capitalize(a.label.split(": ").slice(1).join(": ") || a.label)),
        more: Math.max(0, acts.length - 2),
        age: timeAgo(p.createdAt),
        autopilot: p.source === "autopilot",
      };
    }),
    ...findings.map(
      (f): TodoItem => ({
        kind: "finding",
        id: f.key,
        type: f.kind,
        title: f.title,
        platform: f.platform,
        impact: f.impactMinor > 0 && f.kind !== "low_stock" ? whole(f.impactMinor) : null,
        productId: f.productId,
        prompt: f.prompt,
      }),
    ),
  ];

  // ---- Money ----
  const leaks = findings.filter((f) => f.impactMinor > 0 && f.kind !== "low_stock");
  const leakTotal = leaks.reduce((a, f) => a + f.impactMinor, 0);
  const biggestLeak = Math.max(1, ...leaks.map((f) => f.impactMinor));
  const fixAllPrompt = `Fix my money leaks. Here is what the scanner found:\n${leaks
    .map((f) => `- ${f.title} (${whole(f.impactMinor)}/month)`)
    .join("\n")}\nPropose one plan that fixes as many as my rules allow, and tell me what you left out and why.`;

  const revenueDaily = history.total.map((d) => d.revenueMinor);
  const revenueChange = periodChange(revenueDaily);
  const unitsChange = periodChange(history.total.map((d) => d.units));
  const margin = snap.totals.revenue30dMinor > 0 ? (snap.totals.profit30dMinor / snap.totals.revenue30dMinor) * 100 : 0;
  const adRevenue = snap.ads.reduce((a, x) => a + x.ad.revenue30dMinor, 0);
  const roas = snap.totals.adSpend30dMinor > 0 ? adRevenue / snap.totals.adSpend30dMinor : null;
  const byPlatform = Object.entries(snap.byPlatform).sort((a, b) => b[1].revenue30dMinor - a[1].revenue30dMinor);

  const SHORT: Record<string, string> = {
    out_of_stock: "Sold out on",
    low_stock: "Restock plan for",
    ad_losing_money: "Losing ad on",
    below_margin: "Fix price of",
  };
  const suggestions = [
    ...findings
      .filter((f) => f.severity !== "low")
      .slice(0, 2)
      .map((f) => {
        const product = f.productId ? snap.products.find((p) => p.product.id === f.productId)?.product.name : undefined;
        const label = SHORT[f.kind] && product ? `${SHORT[f.kind]} ${product}` : f.title;
        return { label: label.replace(/ on$/, ""), prompt: f.prompt };
      }),
    { label: "My real profit this month", prompt: "What was my real profit this month?" },
  ];

  return (
    <div>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <h1 className="font-display text-[30px] sm:text-[34px]">
          {greeting(ctx.business.timezone)}, {firstName}.
        </h1>
        <p className="text-[14px] text-muted">{today}</p>
      </header>

      <SetupGuide steps={steps} />

      {/* Act: ask for anything, or stop the money leaking. */}
      <section className="grid gap-4 lg:grid-cols-[1fr_400px]">
        <AskBox suggestions={suggestions} />
        <Screen
          label="Leaking each month"
          status={status}
          className="flex flex-col"
        >
          <div className="flex flex-1 flex-col px-5 pt-4 pb-5">
            <p className={`readout text-[52px] ${leakTotal ? "text-bad" : "text-screen-ink"}`}>
              <CountUp value={leakTotal} currency={cur} />
            </p>
            <ul className="mt-5 space-y-3">
              {leaks.slice(0, 3).map((f) => (
                <li key={f.key}>
                  <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                    <span className="truncate text-screen-soft">{f.title}</span>
                    <span className="readout shrink-0 text-[12.5px] text-screen-muted">{whole(f.impactMinor)}</span>
                  </div>
                  <Meter value={f.impactMinor} max={biggestLeak} segments={30} tone="bad" height={5} className="mt-1.5" />
                </li>
              ))}
              {leaks.length === 0 && <li className="text-[13px] text-screen-muted">Nothing is leaking. Prices, stock and ads pass your rules.</li>}
            </ul>
            {leakTotal > 0 && (
              <div className="mt-auto pt-6">
                <AskButton prompt={fixAllPrompt} className="btn-primary h-10 w-full">
                  <Sparkles size={15} /> Fix all with AI
                </AskButton>
              </div>
            )}
          </div>
        </Screen>
      </section>

      <Section id="todo" title="Needs you" count={todo.length} className="mt-12">
        {todo.length === 0 ? (
          <div className="rounded-[22px] border border-dashed border-line-strong px-6 py-10 text-center text-[14px] text-muted">
            Nothing needs you. Stock, prices and ads all pass your rules.
          </div>
        ) : (
          <TodoList items={todo} />
        )}
      </Section>

      <Section title="Your business" className="mt-12">
        <Screen label="Last 30 days, every platform" status={status}>
          <div className="grid grid-cols-2 gap-x-6 gap-y-7 px-5 pt-5 lg:grid-cols-4">
            <Readout label="Sales" size="lg" value={<CountUp value={snap.totals.revenue30dMinor} currency={cur} />} note={<Delta pct={revenueChange.pct} />} />
            <Readout
              label="Real profit"
              size="lg"
              value={<CountUp value={snap.totals.profit30dMinor} currency={cur} />}
              note={`${margin.toFixed(0)}% margin`}
            />
            <Readout label="Units sold" size="lg" value={<CountUp value={snap.totals.unitsSold30d} />} note={<Delta pct={unitsChange.pct} />} />
            <Readout
              label="Ad return"
              size="lg"
              value={roas === null ? "None" : <CountUp value={roas} decimals={1} suffix="×" />}
              note={`${whole(snap.totals.adSpend30dMinor)} spent`}
            />
          </div>
          <div className="grid gap-8 px-5 pt-8 pb-5 lg:grid-cols-[1fr_280px]">
            <div>
              <p className="mb-3 text-[12.5px] text-screen-muted">Daily sales, 90 days</p>
              <Spectrum days={history.days} values={revenueDaily} currency={cur} />
            </div>
            <div>
              <p className="mb-3 text-[12.5px] text-screen-muted">Sales by platform</p>
              <ul className="space-y-3.5">
                {byPlatform.map(([platform, v]) => {
                  const share = v.revenue30dMinor / Math.max(1, snap.totals.revenue30dMinor);
                  return (
                    <li key={platform} className="flex items-center gap-3">
                      <PlatformIcon platform={platform} size={26} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between text-[12.5px]">
                          <span className="text-screen-soft">{platformInfo(platform).name}</span>
                          <span className="readout text-[12.5px]">{Math.round(share * 100)}%</span>
                        </div>
                        <Meter value={share} segments={20} height={5} className="mt-1.5" />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </Screen>
      </Section>
    </div>
  );
}
