/**
 * End-to-end smoke test against a running dev stack (npm run dev).
 * Creates a throwaway account, connects every platform with demo data, checks
 * the merged numbers, proposes a plan, approves it and waits for the worker.
 * Uses no AI calls.
 */
import { and, eq } from "drizzle-orm";
import { db, pool, schema } from "../src/db";
import { loadSnapshot } from "../src/lib/metrics";
import { formatMoney } from "../src/lib/money";
import { approvePlan, getPlan, proposePlan } from "../src/lib/plans";
import { PLATFORMS } from "../src/lib/platforms/registry";
import { scan } from "../src/lib/scanner";
import { syncConnection } from "../src/lib/sync";
import bcrypt from "bcryptjs";

function check(cond: unknown, msg: string) {
  if (!cond) throw new Error(`FAILED: ${msg}`);
  console.log(`  ok  ${msg}`);
}

async function main() {
  const email = `smoke-${Date.now()}@example.test`;
  const [user] = await db
    .insert(schema.users)
    .values({ email, name: "Smoke Test", passwordHash: await bcrypt.hash("x", 4) })
    .returning();
  const [org] = await db
    .insert(schema.organizations)
    .values({ name: "Smoke Co", trialEndsAt: new Date(Date.now() + 14 * 86400_000) })
    .returning();
  await db.insert(schema.memberships).values({ orgId: org.id, userId: user.id, role: "owner" });
  const [biz] = await db
    .insert(schema.businesses)
    .values({ orgId: org.id, name: "Smoke Co", currency: "AED" })
    .returning();
  await db.insert(schema.businessRules).values({ businessId: biz.id });
  const scope = { orgId: org.id, businessId: biz.id, currency: "AED" };

  console.log("connect all six platforms with demo data");
  for (const p of PLATFORMS) {
    const [c] = await db
      .insert(schema.connections)
      .values({ businessId: biz.id, platform: p.id, mode: "demo" })
      .returning();
    await syncConnection(c.id);
  }

  const snap = await loadSnapshot(biz.id);
  const mug = snap.products.find((p) => p.product.sku === "SM-MUG-BLK")!;
  console.log("black mug merged:", {
    listings: mug.listings.length,
    stock: mug.stockLeft,
    perDay: mug.soldPerDay,
    runsOut: mug.runsOutInDays,
    price: formatMoney(mug.avgPriceMinor, "AED"),
    fees: formatMoney(mug.feesPerUnitMinor, "AED"),
    ads: formatMoney(mug.adsPerUnitMinor, "AED"),
    profit: formatMoney(mug.profitPerUnitMinor, "AED"),
    margin: mug.marginBps / 100,
  });
  check(mug.listings.length === 4, "4 mug listings merged into 1 product");
  check(mug.stockLeft === 45, "45 units left in total");
  check(mug.soldPerDay === 9, "9 sold per day");
  check(mug.runsOutInDays === 5, "runs out in 5 days");
  check(mug.ads.length === 2, "2 ads linked to the mug");

  const findings = scan(snap, "AED");
  console.log(
    "findings:",
    findings.map((f) => `[${f.severity}] ${f.title}`),
  );
  check(
    findings.some((f) => f.kind === "low_stock" && f.productId === mug.product.id),
    "low stock found for the mug",
  );
  check(
    findings.some((f) => f.kind === "ad_losing_money"),
    "losing ad found",
  );
  check(
    findings.some((f) => f.kind === "below_margin"),
    "below-margin price found",
  );
  check(
    findings.some((f) => f.kind === "out_of_stock"),
    "out-of-stock listing found",
  );

  console.log("propose: mug +5% everywhere, pause its ads, plus one rule-breaking price");
  const cheap = snap.products
    .find((p) => p.product.sku === "SM-CST-BMB")!
    .listings.find((l) => l.platform === "shopify")!;
  const pour = snap.products
    .find((p) => p.product.sku === "SM-POUR-01")!
    .listings.find((l) => l.platform === "amazon")!;
  const { planId, checked } = await proposePlan(scope, null, "Raise the black mug 5% everywhere and pause its ads", [
    ...mug.listings.map((l) => ({
      type: "set_price" as const,
      targetId: l.id,
      priceMinor: Math.round(l.priceMinor * 1.05),
    })),
    ...mug.ads.map((a) => ({ type: "pause_ad" as const, targetId: a.id })),
    { type: "set_price" as const, targetId: pour.id, priceMinor: 19800 }, // improves a bad margin: warning, still runs
    { type: "set_price" as const, targetId: cheap.id, priceMinor: 3000 }, // 45 -> 30: too big a cut, under margin
  ]);
  for (const c of checked) console.log(`  ${c.checkStatus.padEnd(7)} ${c.label}  ${c.checkNote}`);
  check(checked.filter((c) => c.checkStatus === "safe").length === 6, "6 actions safe");
  check(checked.at(-2)!.checkStatus === "warning", "margin-improving price allowed with a warning");
  check(checked.at(-1)!.checkStatus === "blocked", "rule-breaking price blocked");

  let threw = false;
  try {
    await proposePlan(scope, null, "bad", [
      { type: "set_price", targetId: "00000000-0000-0000-0000-000000000000", priceMinor: 100 },
    ]);
  } catch {
    threw = true;
  }
  check(threw, "unknown target rejected");

  console.log("approve and wait for the worker");
  await approvePlan(scope, org, user.id, planId);
  let threwTwice = false;
  try {
    await approvePlan(scope, org, user.id, planId);
  } catch {
    threwTwice = true;
  }
  check(threwTwice, "second approval refused");

  const started = Date.now();
  let view = await getPlan(biz.id, planId);
  while (view!.plan.status === "running" && Date.now() - started < 60_000) {
    await new Promise((r) => setTimeout(r, 500));
    view = await getPlan(biz.id, planId);
    const line = view!.actions.map((a) => `${a.platform}:${a.status}:${a.progress}`).join("  ");
    process.stdout.write(`\r  ${line}`.slice(0, 200));
  }
  console.log(`\n  plan finished as "${view!.plan.status}" in ${Date.now() - started}ms`);
  check(view!.plan.status === "partial", "plan partial (7 done, 1 skipped by rules)");
  check(view!.actions.filter((a) => a.status === "done").length === 7, "7 actions done");

  const after = await loadSnapshot(biz.id);
  const mug2 = after.products.find((p) => p.product.sku === "SM-MUG-BLK")!;
  check(
    mug2.listings.every((l) => l.priceMinor === 6300),
    "every mug listing now 63",
  );
  check(
    mug2.ads.every((a) => a.status === "paused"),
    "both mug ads paused",
  );

  const jobs = await db
    .select()
    .from(schema.jobs)
    .where(and(eq(schema.jobs.kind, "execute_action")));
  const mine = jobs.filter((j) =>
    view!.actions.some((a) => a.id === (j.payload as { planActionId: string }).planActionId),
  );
  check(mine.length === 7 && mine.every((j) => j.status === "done"), "7 jobs, all done, none duplicated");

  const log = await db.select().from(schema.auditLog).where(eq(schema.auditLog.businessId, biz.id));
  check(
    log.some((l) => l.event === "plan.approved") && log.filter((l) => l.event === "action.done").length === 7,
    "audit log has approval and 7 done actions",
  );

  await db.delete(schema.organizations).where(eq(schema.organizations.id, org.id));
  await db.delete(schema.users).where(eq(schema.users.id, user.id));
  console.log("\nSMOKE TEST PASSED");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
