"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { canEdit, requireCtx, type Ctx } from "@/lib/auth";
import { planOf } from "@/lib/billing";
import { isPlatformId, platformInfo } from "@/lib/platforms";
import { enqueue } from "@/lib/queue";
import { syncConnection } from "@/lib/sync";

export type ActionState = { error?: string; ok?: string } | undefined;

async function guard(ctx: Ctx, platform: string): Promise<string | null> {
  if (!canEdit(ctx.role)) return "Your role can view but not change connections.";
  if (!isPlatformId(platform)) return "Unknown platform.";
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.connections)
    .where(eq(schema.connections.businessId, ctx.business.id));
  const limit = planOf(ctx.org.plan).platformsPerBusiness;
  if (n >= limit) return `Your ${planOf(ctx.org.plan).name} plan allows ${limit} platforms. Upgrade to connect more.`;
  const [existing] = await db
    .select({ id: schema.connections.id })
    .from(schema.connections)
    .where(and(eq(schema.connections.businessId, ctx.business.id), eq(schema.connections.platform, platform)));
  if (existing) return `${platformInfo(platform).name} is already connected.`;
  return null;
}

export async function connectDemo(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireCtx();
  const platform = String(form.get("platform"));
  const problem = await guard(ctx, platform);
  if (problem) return { error: problem };

  const [conn] = await db
    .insert(schema.connections)
    .values({ businessId: ctx.business.id, platform, mode: "demo", accountLabel: "Demo account" })
    .returning({ id: schema.connections.id });
  // Demo data is local and instant, so the first sync runs right away.
  await syncConnection(conn.id);
  await audit(
    { orgId: ctx.org.id, businessId: ctx.business.id },
    { type: "user", userId: ctx.user.id },
    "connection.added",
    { platform, mode: "demo" },
  );
  revalidatePath("/", "layout");
  return { ok: "Connected with demo data." };
}

async function ownConnection(ctx: Ctx, connectionId: string) {
  const [conn] = await db
    .select()
    .from(schema.connections)
    .where(and(eq(schema.connections.id, connectionId), eq(schema.connections.businessId, ctx.business.id)));
  if (!conn) throw new Error("Connection not found");
  return conn;
}

export async function syncNow(form: FormData): Promise<void> {
  const ctx = await requireCtx();
  const conn = await ownConnection(ctx, String(form.get("connectionId")));
  const minute = Math.floor(Date.now() / 60_000);
  await enqueue("sync_connection", { connectionId: conn.id }, `sync:${conn.id}:manual:${minute}`);
  await db.update(schema.connections).set({ status: "syncing" }).where(eq(schema.connections.id, conn.id));
  revalidatePath("/platforms");
}

export async function disconnect(_prev: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requireCtx();
  if (!canEdit(ctx.role)) return { error: "Your role can view but not change connections." };
  const conn = await ownConnection(ctx, String(form.get("connectionId")));
  const [busy] = await db
    .select({ id: schema.planActions.id })
    .from(schema.planActions)
    .where(and(eq(schema.planActions.connectionId, conn.id), inArray(schema.planActions.status, ["queued", "running"])))
    .limit(1);
  if (busy) return { error: "A task is running on this platform. Disconnect after it finishes." };
  await db.delete(schema.connections).where(eq(schema.connections.id, conn.id));
  await audit(
    { orgId: ctx.org.id, businessId: ctx.business.id },
    { type: "user", userId: ctx.user.id },
    "connection.removed",
    { platform: conn.platform, mode: conn.mode },
  );
  revalidatePath("/", "layout");
  return { ok: "Disconnected." };
}
