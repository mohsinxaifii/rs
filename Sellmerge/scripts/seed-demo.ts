/**
 * Local development only: creates a demo login with every platform connected
 * on demo data. Run with the dev stack up: `npm run seed:demo`.
 */
import { eq } from "drizzle-orm";
import { db, pool, schema } from "../src/db";
import { hashPasswordForSeed } from "./seed-helpers";
import { PLATFORMS } from "../src/lib/platforms/registry";
import { syncConnection } from "../src/lib/sync";

import { DEMO_EMAIL } from "../src/lib/demo";

export { DEMO_EMAIL };
export const DEMO_PASSWORD = "sellmerge-demo-2026";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("seed:demo is for local development only");
  const [existing] = await db.select().from(schema.users).where(eq(schema.users.email, DEMO_EMAIL));
  if (existing) {
    console.log(`[seed] ${DEMO_EMAIL} already exists`);
    return;
  }
  const [user] = await db
    .insert(schema.users)
    .values({ email: DEMO_EMAIL, name: "Demo Seller", passwordHash: await hashPasswordForSeed(DEMO_PASSWORD) })
    .returning();
  const [org] = await db
    .insert(schema.organizations)
    .values({ name: "Demo Homeware", trialEndsAt: new Date(Date.now() + 14 * 86400_000) })
    .returning();
  await db.insert(schema.memberships).values({ orgId: org.id, userId: user.id, role: "owner" });
  const [biz] = await db
    .insert(schema.businesses)
    .values({ orgId: org.id, name: "Demo Homeware", currency: "AED" })
    .returning();
  await db.insert(schema.businessRules).values({ businessId: biz.id });
  for (const p of PLATFORMS) {
    const [c] = await db
      .insert(schema.connections)
      .values({ businessId: biz.id, platform: p.id, mode: "demo", accountLabel: "Demo account" })
      .returning();
    await syncConnection(c.id);
  }
  console.log(`[seed] created ${DEMO_EMAIL} with all six platforms on demo data (password in scripts/seed-demo.ts)`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
