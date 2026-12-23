"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { canEdit, requireCtx } from "@/lib/auth";
import { toMinor } from "@/lib/money";

export type CostState = { error?: string; ok?: string } | undefined;

export async function updateCosts(_prev: CostState, form: FormData): Promise<CostState> {
  const ctx = await requireCtx();
  if (!canEdit(ctx.role)) return { error: "Your role can view but not change products." };
  const productId = String(form.get("productId"));
  const unitCost = Number(form.get("unitCost"));
  const delivery = Number(form.get("deliveryCost"));
  if (!Number.isFinite(unitCost) || unitCost < 0 || !Number.isFinite(delivery) || delivery < 0) {
    return { error: "Enter costs as numbers, 0 or more." };
  }
  const res = await db
    .update(schema.products)
    .set({
      unitCostMinor: toMinor(unitCost, ctx.business.currency),
      deliveryCostMinor: toMinor(delivery, ctx.business.currency),
    })
    .where(and(eq(schema.products.id, productId), eq(schema.products.businessId, ctx.business.id)))
    .returning({ name: schema.products.name });
  if (res.length === 0) return { error: "Product not found." };
  await audit(
    { orgId: ctx.org.id, businessId: ctx.business.id },
    { type: "user", userId: ctx.user.id },
    "product.costs_updated",
    { productId, unitCost, delivery },
  );
  revalidatePath(`/products/${productId}`);
  return { ok: "Saved." };
}
