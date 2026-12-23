import { db, schema } from "@/db";

export type Actor = { type: "user"; userId: string } | { type: "ai" } | { type: "system" };

export async function audit(
  scope: { orgId: string; businessId?: string | null },
  actor: Actor,
  event: string,
  detail: Record<string, unknown> = {},
): Promise<void> {
  await db.insert(schema.auditLog).values({
    orgId: scope.orgId,
    businessId: scope.businessId ?? null,
    actorType: actor.type,
    actorUserId: actor.type === "user" ? actor.userId : null,
    event,
    detail,
  });
}
