import { z } from "zod";
import { ctxOr401, canEdit } from "@/lib/auth";
import { toMinor } from "@/lib/money";
import { planDTO } from "@/lib/plan-dto";
import { editPlan, getPlan } from "@/lib/plans";

export async function GET(_req: Request, ctx2: RouteContext<"/api/plans/[id]">) {
  const ctx = await ctxOr401();
  if (ctx instanceof Response) return ctx;
  const { id } = await ctx2.params;
  if (!z.uuid().safeParse(id).success) return Response.json({ error: "Not found" }, { status: 404 });
  const dto = await planDTO(ctx.business.id, id, ctx.business.currency);
  return dto ? Response.json(dto) : Response.json({ error: "Not found" }, { status: 404 });
}

const Edits = z.object({
  edits: z
    .array(z.object({ actionId: z.uuid(), remove: z.boolean().optional(), value: z.number().nonnegative().optional() }))
    .min(1),
});

export async function PATCH(req: Request, ctx2: RouteContext<"/api/plans/[id]">) {
  const ctx = await ctxOr401();
  if (ctx instanceof Response) return ctx;
  if (!canEdit(ctx.role)) return Response.json({ error: "Your role can't edit plans." }, { status: 403 });
  const { id } = await ctx2.params;
  const parsed = Edits.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !z.uuid().safeParse(id).success)
    return Response.json({ error: "Invalid edit" }, { status: 400 });

  const view = await getPlan(ctx.business.id, id);
  if (!view) return Response.json({ error: "Not found" }, { status: 404 });
  const typeOf = new Map(view.actions.map((a) => [a.id, a.type]));
  const cur = ctx.business.currency;
  try {
    await editPlan(
      { orgId: ctx.org.id, businessId: ctx.business.id, currency: cur },
      { type: "user", userId: ctx.user.id },
      id,
      parsed.data.edits.map((e) => {
        const t = typeOf.get(e.actionId);
        if (e.remove || e.value === undefined) return { actionId: e.actionId, remove: e.remove };
        if (t === "set_price") return { actionId: e.actionId, priceMinor: toMinor(e.value, cur) };
        if (t === "set_ad_budget") return { actionId: e.actionId, budgetMinor: toMinor(e.value, cur) };
        if (t === "set_stock") return { actionId: e.actionId, stock: Math.round(e.value) };
        return { actionId: e.actionId };
      }),
    );
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
  return Response.json(await planDTO(ctx.business.id, id, cur));
}
