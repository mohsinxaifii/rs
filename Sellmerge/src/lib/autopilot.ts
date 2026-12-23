import { and, eq, inArray, isNull, lt, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "./audit";
import { canRunTasks } from "./billing";
import { formatMoney } from "./money";
import { listingUnitProfitMinor, loadSnapshot, marginBps } from "./metrics";
import { approvePlan, proposePlan, supportedActions, type ProposedAction } from "./plans";
import { platformInfo } from "./platforms/registry";

/**
 * Autopilot: standing rules the seller turns on one by one. Each rule looks at
 * the business and, when it finds something, makes a plan. If every action in
 * it passes the seller's rules it runs straight away; if anything needs a
 * second look it waits for approval like any other plan. Everything is logged.
 */

export type AutopilotKind = "pause_losing_ads" | "pause_ads_low_stock" | "raise_to_margin";

export const AUTOPILOT_RULES: {
  kind: AutopilotKind;
  title: string;
  description: string;
  example: string;
}[] = [
  {
    kind: "pause_losing_ads",
    title: "Pause ads that lose money",
    description: "When an ad's sales no longer cover its spend after product costs and fees, pause it.",
    example: "Pour-over · Prospecting lost money last month: paused.",
  },
  {
    kind: "pause_ads_low_stock",
    title: "Pause ads when stock runs low",
    description: "Stop paying for clicks on products that will sell out before you restock.",
    example: "Black mug runs out in 5 days: its 2 ads paused.",
  },
  {
    kind: "raise_to_margin",
    title: "Keep every price above your margin rule",
    description: "Raise a price that has slipped under your margin rule, within your largest allowed price change.",
    example: "Bamboo coaster set on Noon: 29 to 31.",
  },
];

const RUN_EVERY_MS = 5 * 60_000;

export async function ensureAutopilotRules(businessId: string) {
  await db
    .insert(schema.autopilotRules)
    .values(AUTOPILOT_RULES.map((r) => ({ businessId, kind: r.kind })))
    .onConflictDoNothing();
}

type Found = { actions: ProposedAction[]; lines: string[] };

type Inputs = { snap: Awaited<ReturnType<typeof loadSnapshot>>; modeOf: Map<string, string> };

async function loadInputs(businessId: string): Promise<Inputs> {
  const [snap, conns] = await Promise.all([
    loadSnapshot(businessId),
    db
      .select({ id: schema.connections.id, mode: schema.connections.mode })
      .from(schema.connections)
      .where(eq(schema.connections.businessId, businessId)),
  ]);
  return { snap, modeOf: new Map(conns.map((c) => [c.id, c.mode])) };
}

async function evaluate(businessId: string, currency: string, kind: AutopilotKind): Promise<Found> {
  return evaluateWith(await loadInputs(businessId), currency, kind);
}

function evaluateWith({ snap, modeOf }: Inputs, currency: string, kind: AutopilotKind): Found {
  const can = (platform: string, connectionId: string, type: ProposedAction["type"]) =>
    supportedActions(platform, modeOf.get(connectionId) ?? "demo").includes(type);
  const found: Found = { actions: [], lines: [] };

  if (kind === "pause_losing_ads") {
    for (const a of snap.ads) {
      if (a.ad.status !== "active" || a.profit30dMinor === null || a.profit30dMinor >= 0) continue;
      if (!can(a.ad.platform, a.ad.connectionId, "pause_ad")) continue;
      found.actions.push({ type: "pause_ad", targetId: a.ad.id });
      found.lines.push(`${a.ad.name} lost ${formatMoney(-a.profit30dMinor, currency)}`);
    }
  }

  if (kind === "pause_ads_low_stock") {
    for (const pm of snap.products) {
      if (pm.runsOutInDays === null || pm.runsOutInDays >= snap.rules.lowStockDays) continue;
      const active = pm.ads.filter((ad) => ad.status === "active" && can(ad.platform, ad.connectionId, "pause_ad"));
      if (active.length === 0) continue;
      for (const ad of active) found.actions.push({ type: "pause_ad", targetId: ad.id });
      found.lines.push(`${pm.product.name} runs out in ${Math.floor(pm.runsOutInDays)} days`);
    }
  }

  if (kind === "raise_to_margin") {
    const min = snap.rules.minMarginBps;
    for (const pm of snap.products) {
      const p = pm.product;
      if (p.unitCostMinor === 0) continue;
      for (const l of pm.listings) {
        if (l.status !== "active" || !can(l.platform, l.connectionId, "set_price")) continue;
        const profit = listingUnitProfitMinor(l, l.priceMinor, p, pm.adsPerUnitMinor);
        if (marginBps(profit, l.priceMinor) >= min) continue;
        // Smallest price that meets the rule, rounded up to a whole unit of currency.
        const fixed = p.unitCostMinor + l.feeFixedMinor + pm.adsPerUnitMinor + p.deliveryCostMinor;
        const share = 1 - l.feeBps / 10000 - min / 10000;
        if (share <= 0) continue;
        const unit = 100; // whole units of currency
        let target = Math.ceil(fixed / share / unit) * unit;
        while (marginBps(listingUnitProfitMinor(l, target, p, pm.adsPerUnitMinor), target) < min) target += unit;
        const cap = Math.floor(l.priceMinor * (1 + snap.rules.maxPriceChangeBps / 10000));
        target = Math.min(target, cap);
        if (target <= l.priceMinor) continue;
        found.actions.push({ type: "set_price", targetId: l.id, priceMinor: target });
        found.lines.push(
          `${p.name} on ${platformInfo(l.platform).name}: ${formatMoney(l.priceMinor, currency)} to ${formatMoney(target, currency)}`,
        );
      }
    }
  }
  return found;
}

/** What each rule would act on right now, for the Autopilot page. Changes nothing. */
export async function previewAutopilot(
  businessId: string,
  currency: string,
): Promise<Record<AutopilotKind, { count: number; first: string | null }>> {
  const [inputs, busy] = await Promise.all([loadInputs(businessId), busyTargets(businessId)]);
  const out = {} as Record<AutopilotKind, { count: number; first: string | null }>;
  for (const r of AUTOPILOT_RULES) {
    const f = evaluateWith(inputs, currency, r.kind);
    const open = f.actions.filter((a) => !busy.has(a.targetId));
    out[r.kind] = { count: open.length, first: open.length ? (f.lines[0] ?? null) : null };
  }
  return out;
}

/** Targets already in a plan that's waiting or running are left alone. */
async function busyTargets(businessId: string): Promise<Set<string>> {
  const rows = await db
    .select({ targetId: schema.planActions.targetId })
    .from(schema.planActions)
    .innerJoin(schema.plans, eq(schema.plans.id, schema.planActions.planId))
    .where(and(eq(schema.plans.businessId, businessId), inArray(schema.plans.status, ["pending", "running"])));
  return new Set(rows.map((r) => r.targetId));
}

export type AutopilotRunResult = { kind: AutopilotKind; planId: string | null; ran: boolean; actions: number };

export async function runAutopilotRule(
  rule: typeof schema.autopilotRules.$inferSelect,
): Promise<AutopilotRunResult> {
  const [row] = await db
    .select({ business: schema.businesses, org: schema.organizations })
    .from(schema.businesses)
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.businesses.orgId))
    .where(eq(schema.businesses.id, rule.businessId));
  const kind = rule.kind as AutopilotKind;
  const result: AutopilotRunResult = { kind, planId: null, ran: false, actions: 0 };
  await db.update(schema.autopilotRules).set({ lastRunAt: new Date() }).where(eq(schema.autopilotRules.id, rule.id));
  if (!row || !rule.enabled) return result;
  const { business, org } = row;

  const found = await evaluate(business.id, business.currency, kind);
  const busy = await busyTargets(business.id);
  const actions = found.actions.filter((a) => !busy.has(a.targetId));
  if (actions.length === 0) return result;

  const def = AUTOPILOT_RULES.find((r) => r.kind === kind)!;
  const scope = { orgId: org.id, businessId: business.id, currency: business.currency };
  const { planId, checked } = await proposePlan(scope, null, `Autopilot: ${def.title}. ${found.lines.join("; ")}.`, actions, {
    source: "autopilot",
    autopilotRuleId: rule.id,
  });
  result.planId = planId;
  result.actions = actions.length;

  // Runs on its own only when every change passes the seller's rules.
  if (checked.every((c) => c.checkStatus === "safe") && canRunTasks(org)) {
    await approvePlan(scope, org, null, planId);
    result.ran = true;
    await db
      .update(schema.autopilotRules)
      .set({ actionsTaken: rule.actionsTaken + actions.length })
      .where(eq(schema.autopilotRules.id, rule.id));
  } else {
    await audit(scope, { type: "system" }, "autopilot.needs_approval", { planId, rule: kind });
  }
  return result;
}

/** Called by the worker: runs every enabled rule that hasn't run in the last few minutes. */
export async function runDueAutopilot(): Promise<number> {
  const due = await db
    .select()
    .from(schema.autopilotRules)
    .where(
      and(
        eq(schema.autopilotRules.enabled, true),
        or(isNull(schema.autopilotRules.lastRunAt), lt(schema.autopilotRules.lastRunAt, new Date(Date.now() - RUN_EVERY_MS))),
      ),
    );
  let made = 0;
  for (const rule of due) {
    try {
      if ((await runAutopilotRule(rule)).planId) made++;
    } catch (err) {
      console.error(`[autopilot] ${rule.kind} failed`, err);
    }
  }
  return made;
}
