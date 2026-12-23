"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { requireCtx, selectBusiness } from "@/lib/auth";
import { planOf } from "@/lib/billing";
import { pctToBps } from "@/lib/money";

export type SettingsState = { error?: string; ok?: string } | undefined;

const Rules = z.object({
  minMarginPct: z.coerce.number().min(0).max(90),
  maxPriceChangePct: z.coerce.number().min(1).max(100),
  lowStockDays: z.coerce.number().int().min(1).max(90),
  notes: z.string().max(2000),
  reportChannel: z.enum(["email", "whatsapp"]),
  reportContact: z.string().trim().max(200),
  reportHour: z.coerce.number().int().min(0).max(23),
});

export async function saveRules(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const ctx = await requireCtx();
  if (ctx.role !== "owner" && ctx.role !== "admin") return { error: "Only owners and admins can change rules." };
  const parsed = Rules.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const r = parsed.data;
  await db
    .update(schema.businessRules)
    .set({
      minMarginBps: pctToBps(r.minMarginPct),
      maxPriceChangeBps: pctToBps(r.maxPriceChangePct),
      lowStockDays: r.lowStockDays,
      notes: r.notes,
      reportChannel: r.reportChannel,
      reportContact: r.reportContact,
      reportHour: r.reportHour,
    })
    .where(eq(schema.businessRules.businessId, ctx.business.id));
  await audit(
    { orgId: ctx.org.id, businessId: ctx.business.id },
    { type: "user", userId: ctx.user.id },
    "rules.updated",
    r,
  );
  revalidatePath("/", "layout");
  return { ok: "Saved. The AI and every plan check use these rules from now on." };
}

const NewBusiness = z.object({
  name: z.string().trim().min(1, "Enter a business name"),
  currency: z.enum(["AED", "SAR", "USD", "EUR", "GBP"]),
});

export async function addBusiness(_prev: SettingsState, form: FormData): Promise<SettingsState> {
  const ctx = await requireCtx();
  if (ctx.role !== "owner" && ctx.role !== "admin") return { error: "Only owners and admins can add businesses." };
  const limit = planOf(ctx.org.plan).businesses;
  if (ctx.businesses.length >= limit)
    return {
      error: `Your ${planOf(ctx.org.plan).name} plan includes ${limit} business${limit === 1 ? "" : "es"}. The Agency plan adds client businesses.`,
    };
  const parsed = NewBusiness.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const id = await db.transaction(async (tx) => {
    const [b] = await tx
      .insert(schema.businesses)
      .values({ orgId: ctx.org.id, ...parsed.data })
      .returning({ id: schema.businesses.id });
    await tx.insert(schema.businessRules).values({ businessId: b.id });
    return b.id;
  });
  await audit(
    { orgId: ctx.org.id, businessId: id },
    { type: "user", userId: ctx.user.id },
    "business.created",
    parsed.data,
  );
  await selectBusiness(id);
  revalidatePath("/", "layout");
  return { ok: `${parsed.data.name} added and selected.` };
}
