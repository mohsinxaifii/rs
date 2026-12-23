import { and, asc, eq, sql } from "drizzle-orm";
import { AppShell } from "@/components/app-shell";
import { db, schema } from "@/db";
import { requireCtx } from "@/lib/auth";
import { planOf, trialDaysLeft } from "@/lib/billing";
import { connectablePlatforms } from "@/lib/connectors/flow";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireCtx();
  const [products, [pending], [autopilot], connections] = await Promise.all([
    db
      .select({ id: schema.products.id, name: schema.products.name, sku: schema.products.sku })
      .from(schema.products)
      .where(eq(schema.products.businessId, ctx.business.id))
      .orderBy(asc(schema.products.name))
      .limit(200),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.plans)
      .where(and(eq(schema.plans.businessId, ctx.business.id), eq(schema.plans.status, "pending"))),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.autopilotRules)
      .where(and(eq(schema.autopilotRules.businessId, ctx.business.id), eq(schema.autopilotRules.enabled, true))),
    db
      .select({
        platform: schema.connections.platform,
        mode: schema.connections.mode,
        accountLabel: schema.connections.accountLabel,
      })
      .from(schema.connections)
      .where(eq(schema.connections.businessId, ctx.business.id)),
  ]);

  return (
    <AppShell
      user={{ name: ctx.user.name, email: ctx.user.email }}
      business={{ id: ctx.business.id, name: ctx.business.name }}
      businesses={ctx.businesses.map((b) => ({ id: b.id, name: b.name }))}
      plan={{
        label: ctx.org.plan === "trial" ? "Free trial" : `${planOf(ctx.org.plan).name} plan`,
        trial: ctx.org.plan === "trial",
        daysLeft: trialDaysLeft(ctx.org.trialEndsAt),
      }}
      pendingApprovals={pending?.n ?? 0}
      autopilotOn={autopilot?.n ?? 0}
      products={products}
      connections={connections}
      connectable={connectablePlatforms()}
    >
      {children}
    </AppShell>
  );
}
