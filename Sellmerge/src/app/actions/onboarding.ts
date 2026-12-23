"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "@/lib/audit";
import { canEdit, requireCtx } from "@/lib/auth";
import { planOf } from "@/lib/billing";
import { loadSnapshot } from "@/lib/metrics";
import { formatMoney } from "@/lib/money";
import { isPlatformId } from "@/lib/platforms/registry";
import { scan } from "@/lib/scanner";
import { syncConnection } from "@/lib/sync";

export type OnboardResult =
  | { error: string }
  | {
      platforms: { platform: string; listings: number; ads: number }[];
      products: number;
      currency: string;
      leak: string;
      leakMinor: number;
      leakCount: number;
      top: { title: string; impact: string; impactMinor: number }[];
    };

/** Connects the chosen platforms with demo data, syncs them, and runs the first scan. */
export async function onboardDemo(platforms: string[]): Promise<OnboardResult> {
  const ctx = await requireCtx();
  if (!canEdit(ctx.role)) return { error: "Your role can view but not connect platforms." };
  const chosen = [...new Set(platforms.filter(isPlatformId))];
  if (chosen.length === 0) return { error: "Pick at least one platform." };

  const existing = await db
    .select({ platform: schema.connections.platform })
    .from(schema.connections)
    .where(eq(schema.connections.businessId, ctx.business.id));
  const have = new Set(existing.map((c) => c.platform));
  const limit = planOf(ctx.org.plan).platformsPerBusiness;
  const toAdd = chosen.filter((p) => !have.has(p)).slice(0, Math.max(0, limit - have.size));

  for (const platform of toAdd) {
    const [conn] = await db
      .insert(schema.connections)
      .values({ businessId: ctx.business.id, platform, mode: "demo", accountLabel: "Demo account" })
      .returning({ id: schema.connections.id });
    await syncConnection(conn.id);
  }
  await audit(
    { orgId: ctx.org.id, businessId: ctx.business.id },
    { type: "user", userId: ctx.user.id },
    "onboarding.demo_connected",
    { platforms: toAdd },
  );

  const snap = await loadSnapshot(ctx.business.id);
  const findings = scan(snap, ctx.business.currency).filter((f) => f.impactMinor > 0 && f.kind !== "low_stock");
  const money = (m: number) => formatMoney(m, ctx.business.currency, { round: true });
  const counts = new Map<string, { listings: number; ads: number }>();
  for (const pm of snap.products)
    for (const l of pm.listings) {
      const c = counts.get(l.platform) ?? { listings: 0, ads: 0 };
      c.listings++;
      counts.set(l.platform, c);
    }
  for (const a of snap.ads) {
    const c = counts.get(a.ad.platform) ?? { listings: 0, ads: 0 };
    c.ads++;
    counts.set(a.ad.platform, c);
  }
  revalidatePath("/", "layout");
  return {
    platforms: chosen.map((p) => ({ platform: p, ...(counts.get(p) ?? { listings: 0, ads: 0 }) })),
    products: snap.products.length,
    currency: ctx.business.currency,
    leak: money(findings.reduce((a, f) => a + f.impactMinor, 0)),
    leakMinor: findings.reduce((a, f) => a + f.impactMinor, 0),
    leakCount: findings.length,
    top: [...findings]
      .sort((a, b) => b.impactMinor - a.impactMinor)
      .slice(0, 3)
      .map((f) => ({ title: f.title, impact: money(f.impactMinor), impactMinor: f.impactMinor })),
  };
}
