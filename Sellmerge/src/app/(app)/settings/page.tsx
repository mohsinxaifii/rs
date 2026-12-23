import { eq } from "drizzle-orm";
import {
  Building2,
  CreditCard,
  NotebookPen,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Store,
  Sunrise,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Led, Meter, Readout } from "@/components/console";
import { AddBusinessForm, RulesForm, SettingsHead } from "@/components/settings-forms";
import { PageHeader } from "@/components/ui";
import { db, schema } from "@/db";
import { requireCtx } from "@/lib/auth";
import { PLANS, PRICE_CURRENCY, planOf, trialDaysLeft, type PlanId } from "@/lib/billing";
import { formatMoney } from "@/lib/money";

const PLAN_ICON: Record<PlanId, LucideIcon> = {
  trial: Sparkles,
  starter: Store,
  growth: TrendingUp,
  agency: Building2,
};

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "#rules", label: "Your rules", icon: ShieldCheck },
  { href: "#notes", label: "Notes for Sellmerge", icon: NotebookPen },
  { href: "#report", label: "Daily report", icon: Sunrise },
  { href: "#plan", label: "Plan", icon: CreditCard },
  { href: "#businesses", label: "Businesses", icon: Building2 },
  { href: "#team", label: "Team", icon: Users },
];

export default async function SettingsPage() {
  const ctx = await requireCtx();
  const [[rules], members] = await Promise.all([
    db.select().from(schema.businessRules).where(eq(schema.businessRules.businessId, ctx.business.id)),
    db
      .select({ name: schema.users.name, email: schema.users.email, role: schema.memberships.role })
      .from(schema.memberships)
      .innerJoin(schema.users, eq(schema.users.id, schema.memberships.userId))
      .where(eq(schema.memberships.orgId, ctx.org.id)),
  ]);
  const isAdmin = ctx.role === "owner" || ctx.role === "admin";
  const daysLeft = trialDaysLeft(ctx.org.trialEndsAt);
  const onTrial = ctx.org.plan === "trial";

  return (
    <>
      <PageHeader
        icon={SettingsIcon}
        title="Settings"
        purpose={`The rules Sellmerge follows for ${ctx.business.name}, plus your plan and team.`}
      />

      <div className="grid gap-12 lg:grid-cols-[190px_1fr]">
        <nav className="hidden lg:block" aria-label="Settings sections">
          <ul className="sticky top-24 space-y-0.5">
            {NAV.map((n) => (
              <li key={n.href}>
                <a
                  href={n.href}
                  className="flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-[13.5px] text-ink-soft transition-colors hover:bg-panel hover:text-ink"
                >
                  <n.icon size={15} strokeWidth={1.75} /> {n.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 max-w-4xl space-y-14">
          <RulesForm
            canEdit={isAdmin}
            currency={ctx.business.currency}
            values={{
              minMarginPct: rules.minMarginBps / 100,
              maxPriceChangePct: rules.maxPriceChangeBps / 100,
              lowStockDays: rules.lowStockDays,
              notes: rules.notes,
              reportChannel: rules.reportChannel,
              reportContact: rules.reportContact,
              reportHour: rules.reportHour,
            }}
          />

          <section id="plan" className="scroll-mt-24">
            <SettingsHead
              title="Plan"
              purpose={
                onTrial
                  ? "Everything is open during your free trial. Pick a plan before it ends to keep changes running."
                  : `You're on ${planOf(ctx.org.plan).name}.`
              }
            />
            {onTrial && (
              <div className="screen mb-3 flex flex-wrap items-end gap-x-10 gap-y-5 p-5">
                <Readout
                  label="Free trial"
                  size="lg"
                  value={daysLeft > 0 ? `${daysLeft} ${daysLeft === 1 ? "day" : "days"}` : "Ended"}
                  note={daysLeft > 0 ? "left to try everything" : "Pick a plan to run changes again"}
                  tone={daysLeft > 0 ? undefined : "bad"}
                />
                <div className="min-w-[220px] flex-1 pb-7">
                  <Meter value={daysLeft} max={14} segments={14} height={10} label="Trial days left" />
                </div>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {(Object.keys(PLANS) as PlanId[]).map((id) => {
                const p = PLANS[id];
                const current = ctx.org.plan === id;
                const Icon = PLAN_ICON[id];
                return (
                  <div key={id} className={`module flex flex-col p-5 ${current ? "border-ink" : ""}`}>
                    <div className="flex items-center justify-between">
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-lg border ${current ? "border-ink bg-ink text-canvas" : "border-line-strong text-ink-soft"}`}
                      >
                        <Icon size={16} strokeWidth={1.75} />
                      </span>
                      {current && (
                        <span className="flex items-center gap-1.5 text-[12px] text-ink-soft">
                          <Led /> Current
                        </span>
                      )}
                    </div>
                    <p className="font-display mt-5 text-[19px] leading-none">{p.name}</p>
                    <p className="mt-2 flex-1 text-[13px] leading-snug text-muted">{p.blurb}</p>
                    <p className="mt-4 text-[13px] text-muted">
                      {p.priceMinor === null ? (
                        "Free for 14 days"
                      ) : (
                        <>
                          <span className="readout text-[17px] text-ink">{formatMoney(p.priceMinor, PRICE_CURRENCY, { round: true })}</span> a month
                        </>
                      )}
                    </p>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[12.5px] text-muted">Checkout is being set up. Every plan includes a monthly AI allowance.</p>
          </section>

          <section id="businesses" className="scroll-mt-24">
            <SettingsHead
              title="Businesses"
              purpose="Each business has its own platforms, products, rules and chats."
            />
            <ul className="module mb-5 divide-y divide-line overflow-hidden">
              {ctx.businesses.map((b) => (
                <li key={b.id} className="flex items-center gap-3 px-5 py-3.5">
                  <Initials name={b.name} square />
                  <span className="flex-1 text-[14px] font-medium">{b.name}</span>
                  {b.id === ctx.business.id && (
                    <span className="flex items-center gap-1.5 text-[12px] text-ink-soft">
                      <Led /> Open now
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {isAdmin && <AddBusinessForm />}
          </section>

          <section id="team" className="scroll-mt-24">
            <SettingsHead title="Team" purpose="People who can open this account. Inviting teammates comes with the Agency plan." />
            <ul className="module divide-y divide-line overflow-hidden">
              {members.map((m) => (
                <li key={m.email} className="flex items-center gap-3 px-5 py-3.5">
                  <Initials name={m.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium">{m.name}</span>
                    <span className="block truncate text-[12.5px] text-muted">{m.email}</span>
                  </span>
                  <span className="chip capitalize">{m.role}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}

function Initials({ name, square = false }: { name: string; square?: boolean }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");
  return (
    <span
      className={`screen readout flex h-9 w-9 shrink-0 items-center justify-center text-[12px] ${square ? "rounded-[10px]" : "rounded-full"}`}
      aria-hidden
    >
      {initials}
    </span>
  );
}
