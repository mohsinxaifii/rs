"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { canEdit, requireCtx } from "@/lib/auth";
import { AUTOPILOT_RULES, ensureAutopilotRules, runAutopilotRule } from "@/lib/autopilot";

export type AutopilotResult = { ok?: string; error?: string };

export async function setAutopilot(kind: string, enabled: boolean): Promise<AutopilotResult> {
  const ctx = await requireCtx();
  if (!canEdit(ctx.role)) return { error: "Your role can view but not change Autopilot." };
  const def = AUTOPILOT_RULES.find((r) => r.kind === kind);
  if (!def) return { error: "Unknown rule." };
  await ensureAutopilotRules(ctx.business.id);
  const [rule] = await db
    .update(schema.autopilotRules)
    .set({ enabled })
    .where(and(eq(schema.autopilotRules.businessId, ctx.business.id), eq(schema.autopilotRules.kind, kind)))
    .returning();
  await audit(
    { orgId: ctx.org.id, businessId: ctx.business.id },
    { type: "user", userId: ctx.user.id },
    enabled ? "autopilot.enabled" : "autopilot.disabled",
    { rule: kind },
  );

  let message = enabled ? `${def.title}: on.` : `${def.title}: off.`;
  if (enabled && rule) {
    // Check right away so the seller sees what it does.
    try {
      const r = await runAutopilotRule(rule);
      if (r.ran) message += ` It just made ${r.actions} change${r.actions === 1 ? "" : "s"}.`;
      else if (r.planId) message += " It found something that needs your approval.";
      else message += " Nothing needs doing right now.";
    } catch (err) {
      message += ` First check failed: ${(err as Error).message}`;
    }
  }
  revalidatePath("/", "layout");
  return { ok: message };
}
