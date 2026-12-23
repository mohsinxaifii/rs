import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { audit, type Actor } from "./audit";
import { canRunTasks } from "./billing";
import { formatMoney } from "./money";
import { listingUnitProfitMinor, loadProduct, marginBps, type Rules } from "./metrics";
import { platformInfo } from "./platforms/registry";
import type { ActionType, PlatformId } from "./platforms/types";
import { enqueue } from "./queue";

/**
 * A plan is a set of absolute changes ("price to 63.00", "ad paused") that the
 * AI proposed. The server checks every action against the seller's rules and
 * the platform's capabilities when proposed, when edited, and again right
 * before it runs. Nothing runs until a person approves.
 */

export type ProposedAction = {
  type: ActionType;
  targetId: string;
  priceMinor?: number;
  stock?: number;
  budgetMinor?: number;
};

type Scope = { orgId: string; businessId: string; currency: string };

export type CheckedAction = {
  connectionId: string;
  platform: string;
  type: ActionType;
  targetKind: "listing" | "ad";
  targetId: string;
  label: string;
  params: schema.ActionParams;
  before: schema.ActionBefore;
  checkStatus: "safe" | "warning" | "blocked";
  checkNote: string;
};

const LISTING_ACTIONS: ActionType[] = ["set_price", "set_stock"];
const AD_ACTIONS: ActionType[] = ["pause_ad", "resume_ad", "set_ad_budget"];

/** What Sellmerge can change on each platform today. */
export function supportedActions(platform: string, mode: string): ActionType[] {
  const kind = platformInfo(platform).kind;
  if (mode === "demo") return kind === "ads" ? AD_ACTIONS : LISTING_ACTIONS;
  if (platform === "shopify") return ["set_price"];
  if (platform === "woocommerce") return ["set_price", "set_stock"];
  return [];
}

async function rulesFor(businessId: string): Promise<Rules> {
  const [r] = await db.select().from(schema.businessRules).where(eq(schema.businessRules.businessId, businessId));
  if (!r) throw new Error("Business rules missing");
  return r;
}

/** Validates one action. Throws for requests that make no sense (unknown target, wrong type). */
export async function checkAction(scope: Scope, a: ProposedAction, rules?: Rules): Promise<CheckedAction> {
  rules ??= await rulesFor(scope.businessId);
  const money = (m: number) => formatMoney(m, scope.currency);
  const isListingAction = LISTING_ACTIONS.includes(a.type);
  if (!isListingAction && !AD_ACTIONS.includes(a.type)) throw new Error(`Unknown action type ${a.type}`);

  if (isListingAction) {
    const [row] = await db
      .select({ listing: schema.listings, conn: schema.connections })
      .from(schema.listings)
      .innerJoin(schema.connections, eq(schema.connections.id, schema.listings.connectionId))
      .where(and(eq(schema.listings.id, a.targetId), eq(schema.listings.businessId, scope.businessId)))
      .limit(1);
    if (!row) throw new Error(`No listing with id ${a.targetId} in this business`);
    const { listing, conn } = row;
    const pname = platformInfo(listing.platform).name;
    const base = {
      connectionId: conn.id,
      platform: listing.platform,
      type: a.type,
      targetKind: "listing" as const,
      targetId: listing.id,
    };

    const notSupported = !supportedActions(conn.platform, conn.mode).includes(a.type);

    if (a.type === "set_price") {
      if (a.priceMinor === undefined || !Number.isInteger(a.priceMinor) || a.priceMinor <= 0) {
        throw new Error("set_price needs a positive new price");
      }
      const label = `${listing.title}: price ${money(listing.priceMinor)} → ${money(a.priceMinor)}`;
      const result = {
        ...base,
        label,
        params: { priceMinor: a.priceMinor },
        before: { priceMinor: listing.priceMinor },
      };
      if (notSupported)
        return { ...result, checkStatus: "blocked", checkNote: `Changing prices on ${pname} isn't supported yet.` };

      const changeBps = Math.round((Math.abs(a.priceMinor - listing.priceMinor) / listing.priceMinor) * 10000);
      if (changeBps > rules.maxPriceChangeBps) {
        return {
          ...result,
          checkStatus: "blocked",
          checkNote: `A ${(changeBps / 100).toFixed(1)}% change is more than your ${rules.maxPriceChangeBps / 100}% limit per change.`,
        };
      }
      const pm = listing.productId ? await loadProduct(scope.businessId, listing.productId) : null;
      if (!pm || pm.product.unitCostMinor === 0) {
        return {
          ...result,
          checkStatus: "warning",
          checkNote: "Product cost unknown, so the margin can't be checked.",
        };
      }
      const m = marginBps(listingUnitProfitMinor(listing, a.priceMinor, pm.product, pm.adsPerUnitMinor), a.priceMinor);
      if (m < rules.minMarginBps) {
        const now = marginBps(
          listingUnitProfitMinor(listing, listing.priceMinor, pm.product, pm.adsPerUnitMinor),
          listing.priceMinor,
        );
        // A change that improves margin is allowed even if it doesn't reach the rule yet.
        if (m > now) {
          return {
            ...result,
            checkStatus: "warning",
            checkNote: `Improves margin to ${(m / 100).toFixed(1)}%, still under your ${rules.minMarginBps / 100}% rule.`,
          };
        }
        return {
          ...result,
          checkStatus: "blocked",
          checkNote: `Margin would be ${(m / 100).toFixed(1)}%, under your ${rules.minMarginBps / 100}% rule.`,
        };
      }
      return { ...result, checkStatus: "safe", checkNote: `Margin ${(m / 100).toFixed(1)}%` };
    }

    // set_stock
    if (a.stock === undefined || !Number.isInteger(a.stock) || a.stock < 0)
      throw new Error("set_stock needs a whole number of units, 0 or more");
    const label = `${listing.title}: stock ${listing.stock} → ${a.stock}`;
    const result = { ...base, label, params: { stock: a.stock }, before: { stock: listing.stock } };
    if (notSupported)
      return { ...result, checkStatus: "blocked", checkNote: `Changing stock on ${pname} isn't supported yet.` };
    return { ...result, checkStatus: "safe", checkNote: "" };
  }

  const [row] = await db
    .select({ ad: schema.ads, conn: schema.connections })
    .from(schema.ads)
    .innerJoin(schema.connections, eq(schema.connections.id, schema.ads.connectionId))
    .where(and(eq(schema.ads.id, a.targetId), eq(schema.ads.businessId, scope.businessId)))
    .limit(1);
  if (!row) throw new Error(`No ad with id ${a.targetId} in this business`);
  const { ad, conn } = row;
  const base = {
    connectionId: conn.id,
    platform: ad.platform,
    type: a.type,
    targetKind: "ad" as const,
    targetId: ad.id,
  };
  const notSupported = !supportedActions(conn.platform, conn.mode).includes(a.type)
    ? `This change isn't supported on ${platformInfo(ad.platform).name} yet.`
    : null;

  if (a.type === "set_ad_budget") {
    if (a.budgetMinor === undefined || !Number.isInteger(a.budgetMinor) || a.budgetMinor < 0) {
      throw new Error("set_ad_budget needs a daily budget, 0 or more");
    }
    const result = {
      ...base,
      label: `${ad.name}: daily budget ${money(ad.dailyBudgetMinor)} → ${money(a.budgetMinor)}`,
      params: { budgetMinor: a.budgetMinor },
      before: { budgetMinor: ad.dailyBudgetMinor },
    };
    if (notSupported) return { ...result, checkStatus: "blocked", checkNote: notSupported };
    if (ad.dailyBudgetMinor > 0 && a.budgetMinor > ad.dailyBudgetMinor * 2) {
      return { ...result, checkStatus: "warning", checkNote: "More than doubles the daily budget." };
    }
    return { ...result, checkStatus: "safe", checkNote: "" };
  }

  const pausing = a.type === "pause_ad";
  const result = {
    ...base,
    label: `${ad.name}: ${pausing ? "pause" : "resume"}`,
    params: {},
    before: { status: ad.status },
  };
  if (notSupported) return { ...result, checkStatus: "blocked", checkNote: notSupported };
  if (!pausing && ad.productId) {
    const pm = await loadProduct(scope.businessId, ad.productId);
    if (pm && pm.runsOutInDays !== null && pm.runsOutInDays < rules.lowStockDays) {
      return {
        ...result,
        checkStatus: "warning",
        checkNote: `${pm.product.name} runs out in ${Math.floor(pm.runsOutInDays)} days.`,
      };
    }
  }
  return { ...result, checkStatus: "safe", checkNote: "" };
}

export async function proposePlan(
  scope: Scope,
  conversationId: string | null,
  summary: string,
  actions: ProposedAction[],
  opts: { source?: "chat" | "autopilot"; autopilotRuleId?: string } = {},
): Promise<{ planId: string; checked: CheckedAction[] }> {
  if (actions.length === 0) throw new Error("A plan needs at least one action");
  if (actions.length > 50) throw new Error("Keep plans to 50 actions or fewer");
  const rules = await rulesFor(scope.businessId);
  const checked: CheckedAction[] = [];
  const problems: string[] = [];
  for (const a of actions) {
    try {
      checked.push(await checkAction(scope, a, rules));
    } catch (err) {
      problems.push((err as Error).message);
    }
  }
  if (problems.length) throw new Error(problems.join("; "));

  const planId = await db.transaction(async (tx) => {
    const [plan] = await tx
      .insert(schema.plans)
      .values({
        businessId: scope.businessId,
        conversationId,
        summary,
        source: opts.source ?? "chat",
        autopilotRuleId: opts.autopilotRuleId ?? null,
      })
      .returning({ id: schema.plans.id });
    await tx.insert(schema.planActions).values(checked.map((c) => ({ ...c, planId: plan.id })));
    return plan.id;
  });
  await audit(scope, opts.source === "autopilot" ? { type: "system" } : { type: "ai" }, "plan.proposed", {
    planId,
    summary,
    actions: checked.length,
    source: opts.source ?? "chat",
  });
  return { planId, checked };
}

/** The seller edits a pending plan: change a value or drop an action. */
export async function editPlan(
  scope: Scope,
  actor: Actor,
  planId: string,
  edits: { actionId: string; remove?: boolean; priceMinor?: number; stock?: number; budgetMinor?: number }[],
): Promise<void> {
  const plan = await pendingPlan(scope.businessId, planId);
  const rules = await rulesFor(scope.businessId);
  const actions = await db.select().from(schema.planActions).where(eq(schema.planActions.planId, plan.id));
  const byId = new Map(actions.map((a) => [a.id, a]));

  const updates: { id: string; checked: CheckedAction }[] = [];
  const removals: string[] = [];
  for (const e of edits) {
    const current = byId.get(e.actionId);
    if (!current) throw new Error("Unknown action");
    if (e.remove) {
      removals.push(current.id);
      continue;
    }
    const checked = await checkAction(
      scope,
      {
        type: current.type as ActionType,
        targetId: current.targetId,
        priceMinor: e.priceMinor ?? current.params.priceMinor,
        stock: e.stock ?? current.params.stock,
        budgetMinor: e.budgetMinor ?? current.params.budgetMinor,
      },
      rules,
    );
    updates.push({ id: current.id, checked });
  }
  if (removals.length === actions.length) throw new Error("A plan needs at least one action. Reject it instead.");

  await db.transaction(async (tx) => {
    if (removals.length) await tx.delete(schema.planActions).where(inArray(schema.planActions.id, removals));
    for (const u of updates) {
      await tx
        .update(schema.planActions)
        .set({
          label: u.checked.label,
          params: u.checked.params,
          before: u.checked.before,
          checkStatus: u.checked.checkStatus,
          checkNote: u.checked.checkNote,
        })
        .where(eq(schema.planActions.id, u.id));
    }
  });
  await audit(scope, actor, "plan.edited", { planId, edits: edits.length });
}

async function pendingPlan(businessId: string, planId: string) {
  const [plan] = await db
    .select()
    .from(schema.plans)
    .where(and(eq(schema.plans.id, planId), eq(schema.plans.businessId, businessId)));
  if (!plan) throw new Error("Plan not found");
  if (plan.status !== "pending") throw new Error(`This plan is already ${plan.status}`);
  return plan;
}

export async function approvePlan(
  scope: Scope,
  org: { plan: string; trialEndsAt: Date },
  /** null when Autopilot approves its own all-safe plan. */
  userId: string | null,
  planId: string,
): Promise<void> {
  if (!canRunTasks(org)) throw new Error("Your plan doesn't include running tasks. Upgrade to run changes.");
  await pendingPlan(scope.businessId, planId);
  const actions = await db.select().from(schema.planActions).where(eq(schema.planActions.planId, planId));
  const runnable = actions.filter((a) => a.checkStatus !== "blocked");
  if (runnable.length === 0) throw new Error("Every change in this plan is blocked by your rules.");

  // Conditional update: a double click or two people approving at once can only start it once.
  const started = await db.transaction(async (tx: Tx) => {
    const won = await tx
      .update(schema.plans)
      .set({ status: "running", approvedBy: userId, approvedAt: new Date() })
      .where(and(eq(schema.plans.id, planId), eq(schema.plans.status, "pending")))
      .returning({ id: schema.plans.id });
    if (won.length === 0) return false;
    const blocked = actions.filter((a) => a.checkStatus === "blocked").map((a) => a.id);
    if (blocked.length) {
      await tx
        .update(schema.planActions)
        .set({ status: "skipped", error: "Blocked by your rules" })
        .where(inArray(schema.planActions.id, blocked));
    }
    await tx
      .update(schema.planActions)
      .set({ status: "queued" })
      .where(
        inArray(
          schema.planActions.id,
          runnable.map((a) => a.id),
        ),
      );
    return true;
  });
  if (!started) throw new Error("This plan was already approved");

  for (const a of runnable) {
    await enqueue("execute_action", { planActionId: a.id }, `plan_action:${a.id}`);
  }
  await audit(scope, userId ? { type: "user", userId } : { type: "system" }, "plan.approved", {
    planId,
    actions: runnable.length,
    by: userId ? "user" : "autopilot",
  });
}

export async function rejectPlan(scope: Scope, userId: string, planId: string): Promise<void> {
  const res = await db
    .update(schema.plans)
    .set({ status: "rejected", finishedAt: new Date() })
    .where(
      and(
        eq(schema.plans.id, planId),
        eq(schema.plans.businessId, scope.businessId),
        eq(schema.plans.status, "pending"),
      ),
    )
    .returning({ id: schema.plans.id });
  if (res.length === 0) throw new Error("Only a pending plan can be rejected");
  await audit(scope, { type: "user", userId }, "plan.rejected", { planId });
}

/** Sets the plan's final status once no action is still waiting or running. */
export async function rollupPlan(planId: string): Promise<void> {
  await db.execute(sql`
    UPDATE plans SET
      status = CASE
        WHEN NOT EXISTS (SELECT 1 FROM plan_actions WHERE plan_id = ${planId} AND status = 'done') THEN 'failed'
        WHEN EXISTS (SELECT 1 FROM plan_actions WHERE plan_id = ${planId} AND status IN ('failed','skipped')) THEN 'partial'
        ELSE 'done' END,
      finished_at = now()
    WHERE id = ${planId} AND status = 'running'
      AND NOT EXISTS (SELECT 1 FROM plan_actions WHERE plan_id = ${planId} AND status IN ('pending','queued','running'))`);
}

export type PlanView = {
  plan: typeof schema.plans.$inferSelect;
  actions: (typeof schema.planActions.$inferSelect)[];
};

export async function getPlan(businessId: string, planId: string): Promise<PlanView | null> {
  const [plan] = await db
    .select()
    .from(schema.plans)
    .where(and(eq(schema.plans.id, planId), eq(schema.plans.businessId, businessId)));
  if (!plan) return null;
  const actions = await db
    .select()
    .from(schema.planActions)
    .where(eq(schema.planActions.planId, planId))
    .orderBy(asc(schema.planActions.platform), asc(schema.planActions.label));
  return { plan, actions };
}

export function platformName(id: string): string {
  return platformInfo(id as PlatformId).name;
}
