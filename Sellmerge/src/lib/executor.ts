import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "./audit";
import { checkAction, rollupPlan } from "./plans";
import { adapterFor } from "./platforms";
import { PlatformError, type ActionType } from "./platforms/types";

/**
 * Runs one approved action on one platform. Called by the worker for an
 * execute_action job. Safe to run again: a finished action is left alone, and
 * every action sets an absolute value, so repeating it gives the same result.
 *
 * Throws a PlatformError with retryable=true to have the queue retry.
 */
export async function executeAction(planActionId: string, isLastAttempt: boolean): Promise<void> {
  const [row] = await db
    .select({ action: schema.planActions, plan: schema.plans, conn: schema.connections, business: schema.businesses })
    .from(schema.planActions)
    .innerJoin(schema.plans, eq(schema.plans.id, schema.planActions.planId))
    .innerJoin(schema.connections, eq(schema.connections.id, schema.planActions.connectionId))
    .innerJoin(schema.businesses, eq(schema.businesses.id, schema.plans.businessId))
    .where(eq(schema.planActions.id, planActionId))
    .limit(1);
  if (!row) return; // plan or connection deleted since approval
  const { action, plan, conn, business } = row;
  if (action.status === "done" || action.status === "failed" || action.status === "skipped") return;

  const scope = { orgId: business.orgId, businessId: business.id, currency: business.currency };
  const setAction = (patch: Partial<typeof schema.planActions.$inferInsert>) =>
    db.update(schema.planActions).set(patch).where(eq(schema.planActions.id, action.id));

  // Data may have changed since approval (a sync, another plan). Check the rules again.
  const recheck = await checkAction(scope, {
    type: action.type as ActionType,
    targetId: action.targetId,
    ...action.params,
  }).catch((err: Error) => ({ checkStatus: "blocked" as const, checkNote: err.message }));
  if (recheck.checkStatus === "blocked") {
    await setAction({
      status: "skipped",
      error: `Stopped before running: ${recheck.checkNote}`,
      finishedAt: new Date(),
    });
    await audit(scope, { type: "system" }, "action.skipped", {
      planId: plan.id,
      actionId: action.id,
      reason: recheck.checkNote,
    });
    await rollupPlan(plan.id);
    return;
  }

  const target =
    action.targetKind === "listing"
      ? (await db.select().from(schema.listings).where(eq(schema.listings.id, action.targetId)))[0]
      : (await db.select().from(schema.ads).where(eq(schema.ads.id, action.targetId)))[0];
  if (!target) {
    await setAction({ status: "failed", error: "The listing or ad no longer exists", finishedAt: new Date() });
    await rollupPlan(plan.id);
    return;
  }

  await setAction({ status: "running", startedAt: action.startedAt ?? new Date(), error: null });

  let lastWrite = 0;
  try {
    await adapterFor(conn, business.currency).apply({
      type: action.type as ActionType,
      externalId: target.externalId,
      meta: target.externalMeta,
      params: action.params,
      onProgress: async (pct) => {
        // Keep progress writes light: at most a few per second.
        if (pct < 100 && Date.now() - lastWrite < 250) return;
        lastWrite = Date.now();
        await setAction({ progress: Math.min(99, pct) });
      },
    });
  } catch (err) {
    const retryable = err instanceof PlatformError ? err.retryable : true;
    const message = (err as Error).message;
    if (retryable && !isLastAttempt) {
      await setAction({ status: "queued", error: `Retrying: ${message}` });
      throw err;
    }
    await setAction({ status: "failed", error: message, finishedAt: new Date() });
    await audit(scope, { type: "system" }, "action.failed", {
      planId: plan.id,
      actionId: action.id,
      label: action.label,
      error: message,
    });
    await rollupPlan(plan.id);
    return;
  }

  // The platform accepted the change; mirror it locally so every view is current.
  const p = action.params;
  if (action.targetKind === "listing") {
    await db
      .update(schema.listings)
      .set(action.type === "set_price" ? { priceMinor: p.priceMinor } : { stock: p.stock })
      .where(eq(schema.listings.id, action.targetId));
  } else {
    const patch =
      action.type === "set_ad_budget"
        ? { dailyBudgetMinor: p.budgetMinor }
        : { status: action.type === "pause_ad" ? "paused" : "active" };
    await db.update(schema.ads).set(patch).where(eq(schema.ads.id, action.targetId));
  }

  await setAction({ status: "done", progress: 100, error: null, finishedAt: new Date() });
  await audit(scope, { type: "system" }, "action.done", {
    planId: plan.id,
    actionId: action.id,
    platform: action.platform,
    label: action.label,
  });
  await rollupPlan(plan.id);
}
