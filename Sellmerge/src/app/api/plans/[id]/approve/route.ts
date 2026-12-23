import { z } from "zod";
import { canEdit, ctxOr401 } from "@/lib/auth";
import { planDTO } from "@/lib/plan-dto";
import { approvePlan } from "@/lib/plans";

export async function POST(_req: Request, ctx2: RouteContext<"/api/plans/[id]/approve">) {
  const ctx = await ctxOr401();
  if (ctx instanceof Response) return ctx;
  if (!canEdit(ctx.role)) return Response.json({ error: "Your role can't approve plans." }, { status: 403 });
  const { id } = await ctx2.params;
  if (!z.uuid().safeParse(id).success) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    await approvePlan(
      { orgId: ctx.org.id, businessId: ctx.business.id, currency: ctx.business.currency },
      ctx.org,
      ctx.user.id,
      id,
    );
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 409 });
  }
  return Response.json(await planDTO(ctx.business.id, id, ctx.business.currency));
}
