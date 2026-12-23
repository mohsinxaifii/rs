/**
 * Tests the "Connect with Shopify" and "Connect with WooCommerce" sign-ins end to end,
 * with the platforms' servers replaced by stand-ins (no network, no real store).
 * Run against the dev database: npx tsx scripts/connect-test.ts
 */
import crypto from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db, pool, schema } from "../src/db";
import type { Ctx } from "../src/lib/auth";
import { acceptWooKeys, finishCallback, startConnect } from "../src/lib/connectors/flow";
import { decryptJson } from "../src/lib/secrets";

process.env.SHOPIFY_CLIENT_ID = "test-client-id";
process.env.SHOPIFY_CLIENT_SECRET = "test-client-secret";
process.env.APP_URL = "https://sellmerge.example";
const BASE = "https://sellmerge.example";

function check(cond: unknown, msg: string) {
  if (!cond) throw new Error(`FAILED: ${msg}`);
  console.log(`  ok  ${msg}`);
}

async function expectError(p: Promise<unknown>, match: RegExp, msg: string) {
  try {
    await p;
  } catch (err) {
    return check(match.test((err as Error).message), `${msg} (${(err as Error).message})`);
  }
  throw new Error(`FAILED: ${msg}: no error`);
}

// Stand-ins for Shopify and WooCommerce.
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (url.endsWith("/admin/oauth/access_token")) {
    const body = JSON.parse(String(init?.body));
    if (body.code !== "good-code" || body.client_secret !== "test-client-secret") return new Response("{}", { status: 400 });
    return Response.json({ access_token: "shpat_from_oauth", scope: "read_products" });
  }
  if (url.includes("/admin/api/") && url.endsWith("/graphql.json")) {
    return Response.json({ data: { shop: { name: "Flow Test Store", currencyCode: "AED" } } });
  }
  if (url.includes("/wp-json/wc/v3/settings/general/woocommerce_currency")) {
    return Response.json({ value: "AED" });
  }
  return realFetch(input, init);
}) as typeof fetch;

function signedShopifyQuery(params: Record<string, string>) {
  const entries = Object.entries(params).sort(([a], [b]) => (a < b ? -1 : 1));
  const hmac = crypto
    .createHmac("sha256", "test-client-secret")
    .update(new URLSearchParams(entries).toString())
    .digest("hex");
  return new URLSearchParams({ ...params, hmac });
}

async function main() {
  const [user] = await db
    .insert(schema.users)
    .values({ email: `connect-${Date.now()}@example.test`, name: "Connect Test", passwordHash: await bcrypt.hash("x", 4) })
    .returning();
  const [org] = await db
    .insert(schema.organizations)
    .values({ name: "Connect Co", trialEndsAt: new Date(Date.now() + 14 * 86400_000) })
    .returning();
  await db.insert(schema.memberships).values({ orgId: org.id, userId: user.id, role: "owner" });
  const [biz] = await db.insert(schema.businesses).values({ orgId: org.id, name: "Connect Co", currency: "AED" }).returning();
  await db.insert(schema.connections).values({ businessId: biz.id, platform: "shopify", mode: "demo" });
  const ctx: Ctx = {
    user: { id: user.id, email: user.email, name: user.name },
    org: { id: org.id, name: org.name, plan: org.plan, trialEndsAt: org.trialEndsAt },
    role: "owner",
    business: { id: biz.id, name: biz.name, currency: "AED", timezone: "Asia/Dubai" },
    businesses: [{ id: biz.id, name: biz.name }],
  };
  const stopJobs = () =>
    db.delete(schema.jobs).where(and(eq(schema.jobs.kind, "sync_connection"), like(schema.jobs.idempotencyKey, "sync:%:connect:%")));

  try {
    console.log("Shopify");
    await expectError(startConnect(ctx, "shopify", { shop: "not a store" }, BASE), /myshopify\.com/, "rejects a bad store address");
    const url = new URL(await startConnect(ctx, "shopify", { shop: "flow-test.myshopify.com" }, BASE));
    check(url.host === "flow-test.myshopify.com" && url.pathname === "/admin/oauth/authorize", "sends the seller to their store's approval page");
    check(url.searchParams.get("client_id") === "test-client-id", "includes Sellmerge's app id");
    check(url.searchParams.get("redirect_uri") === `${BASE}/api/connect/shopify/callback`, "returns to Sellmerge");
    const state = url.searchParams.get("state")!;
    check(state.length >= 30, "uses a long random state");

    const base = { code: "good-code", shop: "flow-test.myshopify.com", state, timestamp: String(Math.floor(Date.now() / 1000)), host: "Zmxvdy10ZXN0Lm15c2hvcGlmeS5jb20vYWRtaW4=" };
    const forged = signedShopifyQuery(base);
    forged.set("hmac", "0".repeat(64));
    await expectError(finishCallback(ctx, "shopify", forged, BASE), /verified/, "rejects a reply with a forged signature");
    await expectError(finishCallback(ctx, "shopify", signedShopifyQuery(base), BASE), /already used/, "a failed sign-in can't be retried with the same check");

    const fresh = new URL(await startConnect(ctx, "shopify", { shop: "flow-test.myshopify.com" }, BASE));
    base.state = fresh.searchParams.get("state")!;
    const label = await finishCallback(ctx, "shopify", signedShopifyQuery(base), BASE);
    await stopJobs();
    check(label === "Flow Test Store", "connects and names the store");
    const conns = await db.select().from(schema.connections).where(eq(schema.connections.businessId, biz.id));
    check(conns.length === 1 && conns[0].mode === "live", "the real store replaced the demo data");
    const creds = decryptJson<Record<string, string>>(conns[0].credentialsEnc!);
    check(creds.accessToken === "shpat_from_oauth" && creds.shop === "flow-test.myshopify.com", "stores the access, encrypted");
    await expectError(finishCallback(ctx, "shopify", signedShopifyQuery(base), BASE), /expired|already used/, "a sign-in can't be replayed");

    const other: Ctx = { ...ctx, user: { ...ctx.user, id: crypto.randomUUID() } };
    const url2 = new URL(await startConnect(ctx, "shopify", { shop: "flow-test.myshopify.com" }, BASE));
    const q2 = signedShopifyQuery({ ...base, state: url2.searchParams.get("state")! });
    await expectError(finishCallback(other, "shopify", q2, BASE), /someone else/, "only the person who started can finish");

    console.log("WooCommerce");
    const wurl = new URL(await startConnect(ctx, "woocommerce", { url: "https://shop.example.com" }, BASE));
    check(wurl.origin === "https://shop.example.com" && wurl.pathname === "/wc-auth/v1/authorize", "sends the seller to their WordPress approval page");
    check(wurl.searchParams.get("callback_url") === `${BASE}/api/connect/woocommerce/keys`, "asks WooCommerce to send keys to Sellmerge");
    const wstate = wurl.searchParams.get("user_id")!;
    await expectError(acceptWooKeys({ user_id: "made-up", consumer_key: "ck", consumer_secret: "cs" }), /expired/, "ignores keys for an unknown sign-in");
    await acceptWooKeys({ key_id: 1, user_id: wstate, consumer_key: "ck_test", consumer_secret: "cs_test", key_permissions: "read_write" });
    await stopJobs();
    const wlabel = await finishCallback(ctx, "woocommerce", new URLSearchParams({ success: "1", user_id: wstate }), BASE);
    check(wlabel === "WooCommerce", "the seller lands back connected");
    const [woo] = await db
      .select()
      .from(schema.connections)
      .where(and(eq(schema.connections.businessId, biz.id), eq(schema.connections.platform, "woocommerce")));
    check(woo?.mode === "live" && decryptJson<Record<string, string>>(woo.credentialsEnc!).consumerKey === "ck_test", "stores WooCommerce's keys, encrypted");

    console.log("Not yet available");
    await expectError(startConnect(ctx, "amazon", {}, BASE), /isn't switched on/, "Amazon waits for approval and import");
    console.log("\nCONNECT TEST PASSED");
  } finally {
    await stopJobs();
    await db.delete(schema.organizations).where(eq(schema.organizations.id, org.id));
    await db.delete(schema.users).where(eq(schema.users.id, user.id));
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
