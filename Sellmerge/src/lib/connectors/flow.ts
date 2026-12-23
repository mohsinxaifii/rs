import crypto from "node:crypto";
import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "../audit";
import type { Ctx } from "../auth";
import { planOf } from "../billing";
import { isPlatformId, platformInfo, PLATFORMS } from "../platforms/registry";
import { PlatformError, type PlatformId } from "../platforms/types";
import { WooCommerceAdapter } from "../platforms/woocommerce";
import { enqueue } from "../queue";
import { encryptJson } from "../secrets";
import { PROVIDERS } from "./providers";

const STATE_TTL_MS = 15 * 60_000;

/** The public address of this app, used in sign-in redirects. */
export function appUrl(requestUrl: string): string {
  return (process.env.APP_URL?.trim() || new URL(requestUrl).origin).replace(/\/$/, "");
}

export const redirectUriFor = (base: string, platform: string) => `${base}/api/connect/${platform}/callback`;

/** Which platforms a seller can connect for real on this server right now. */
export function connectablePlatforms(): PlatformId[] {
  return PLATFORMS.filter((p) => p.connect.importReady && PROVIDERS[p.id]?.configured()).map((p) => p.id);
}

/** Step 1: check the seller may connect, remember the attempt, and return the platform's approval page. */
export async function startConnect(ctx: Ctx, platform: string, extra: Record<string, string>, base: string): Promise<string> {
  if (ctx.role === "viewer") throw new PlatformError("Your role can view but not change connections.", false);
  if (!isPlatformId(platform)) throw new PlatformError("Unknown platform.", false);
  const info = platformInfo(platform);
  const provider = PROVIDERS[platform];
  if (!info.connect.importReady || !provider?.configured()) {
    throw new PlatformError(`Connecting ${info.name} isn't switched on yet.`, false);
  }
  await checkRoom(ctx.business.id, ctx.org.plan, platform);

  const id = crypto.randomBytes(24).toString("base64url");
  // Validates the store address before anything is saved.
  const url = provider.authorizeUrl({ state: id, redirectUri: redirectUriFor(base, platform), appUrl: base, extra });
  await db.delete(schema.oauthStates).where(lt(schema.oauthStates.expiresAt, new Date()));
  await db.insert(schema.oauthStates).values({
    id,
    businessId: ctx.business.id,
    userId: ctx.user.id,
    platform,
    extra,
    expiresAt: new Date(Date.now() + STATE_TTL_MS),
  });
  return url;
}

async function checkRoom(businessId: string, plan: string, platform: string) {
  const rows = await db
    .select({ platform: schema.connections.platform })
    .from(schema.connections)
    .where(eq(schema.connections.businessId, businessId));
  const others = rows.filter((r) => r.platform !== platform).length;
  const limit = planOf(plan).platformsPerBusiness;
  if (others >= limit) {
    throw new PlatformError(`Your ${planOf(plan).name} plan allows ${limit} platforms. Upgrade to connect more.`, false);
  }
}

async function takeState(id: string | null, platform: string) {
  if (!id) throw new PlatformError("This sign-in link is missing its check. Start connecting again.", false);
  const [row] = await db.select().from(schema.oauthStates).where(eq(schema.oauthStates.id, id));
  if (!row || row.platform !== platform || row.expiresAt < new Date()) {
    throw new PlatformError("This sign-in has expired. Start connecting again.", false);
  }
  return row;
}

/** Mark a sign-in used, exactly once even if two requests race. */
async function claim(id: string): Promise<boolean> {
  const rows = await db
    .update(schema.oauthStates)
    .set({ usedAt: new Date() })
    .where(and(eq(schema.oauthStates.id, id), isNull(schema.oauthStates.usedAt)))
    .returning({ id: schema.oauthStates.id });
  return rows.length === 1;
}

/** Step 2 (most platforms): the seller comes back from the platform with an approval code. */
export async function finishCallback(ctx: Ctx, platform: string, query: URLSearchParams, base: string): Promise<string> {
  const provider = PROVIDERS[platform as PlatformId];
  const state = await takeState(query.get("state") ?? query.get("user_id"), platform);
  if (state.userId !== ctx.user.id) throw new PlatformError("This sign-in was started by someone else.", false);

  if (platform === "woocommerce") {
    // WooCommerce already posted the keys to us; the seller is just returning.
    if (query.get("success") === "0") throw new PlatformError("The connection wasn't approved in WooCommerce.", false);
    if (state.error) throw new PlatformError(state.error, false);
    if (!state.connectionId) throw new PlatformError("WooCommerce didn't send Sellmerge its keys. Try again.", false);
    return platformInfo(platform).name;
  }

  if (!(await claim(state.id))) throw new PlatformError("This sign-in was already used. Start connecting again.", false);
  if (query.get("error")) throw new PlatformError(`${platformInfo(platform).name} didn't approve the connection.`, false);
  if (!provider?.complete) throw new PlatformError("Unknown platform.", false);

  const [biz] = await db
    .select({ currency: schema.businesses.currency })
    .from(schema.businesses)
    .where(eq(schema.businesses.id, state.businessId));
  const done = await provider.complete({
    query,
    redirectUri: redirectUriFor(base, platform),
    extra: state.extra,
    currency: biz?.currency ?? "AED",
  });
  await saveLiveConnection(state, done.creds, done.accountLabel);
  return done.accountLabel;
}

/** WooCommerce posts the keys it created for Sellmerge here, before the seller returns. */
export async function acceptWooKeys(body: Record<string, unknown>): Promise<void> {
  const state = await takeState(typeof body.user_id === "string" ? body.user_id : String(body.user_id ?? ""), "woocommerce");
  if (!(await claim(state.id))) throw new PlatformError("Keys already received.", false);
  try {
    const consumerKey = String(body.consumer_key ?? "");
    const consumerSecret = String(body.consumer_secret ?? "");
    if (!consumerKey || !consumerSecret) throw new PlatformError("WooCommerce sent incomplete keys.", false);
    const creds = { url: state.extra.url ?? "", consumerKey, consumerSecret };
    const [biz] = await db
      .select({ currency: schema.businesses.currency })
      .from(schema.businesses)
      .where(eq(schema.businesses.id, state.businessId));
    const accountLabel = await new WooCommerceAdapter(creds, biz?.currency ?? "AED").verify();
    const connectionId = await saveLiveConnection(state, creds, accountLabel);
    await db.update(schema.oauthStates).set({ connectionId }).where(eq(schema.oauthStates.id, state.id));
  } catch (err) {
    await db.update(schema.oauthStates).set({ error: (err as Error).message }).where(eq(schema.oauthStates.id, state.id));
    throw err;
  }
}

/**
 * Store the account access, encrypted. A real account replaces demo data for the
 * same platform; connecting again refreshes the access of an existing one.
 */
async function saveLiveConnection(
  state: { businessId: string; userId: string; platform: string },
  creds: Record<string, string>,
  accountLabel: string,
): Promise<string> {
  const [biz] = await db
    .select({ orgId: schema.businesses.orgId })
    .from(schema.businesses)
    .where(eq(schema.businesses.id, state.businessId));
  const [existing] = await db
    .select({ id: schema.connections.id, mode: schema.connections.mode })
    .from(schema.connections)
    .where(and(eq(schema.connections.businessId, state.businessId), eq(schema.connections.platform, state.platform)));

  let connectionId: string;
  if (existing?.mode === "live") {
    await db
      .update(schema.connections)
      .set({ credentialsEnc: encryptJson(creds), accountLabel, status: "syncing", lastError: null })
      .where(eq(schema.connections.id, existing.id));
    connectionId = existing.id;
  } else {
    if (existing) {
      const [busy] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(schema.planActions)
        .where(and(eq(schema.planActions.connectionId, existing.id), inArray(schema.planActions.status, ["queued", "running"])));
      if (busy?.n) throw new PlatformError("A task is running on the demo data. Try again when it finishes.", false);
      await db.delete(schema.connections).where(eq(schema.connections.id, existing.id));
    }
    const [conn] = await db
      .insert(schema.connections)
      .values({
        businessId: state.businessId,
        platform: state.platform,
        mode: "live",
        accountLabel,
        credentialsEnc: encryptJson(creds),
        status: "syncing",
      })
      .returning({ id: schema.connections.id });
    connectionId = conn.id;
  }
  await enqueue("sync_connection", { connectionId }, `sync:${connectionId}:connect:${Date.now()}`);
  await audit({ orgId: biz.orgId, businessId: state.businessId }, { type: "user", userId: state.userId }, "connection.added", {
    platform: state.platform,
    mode: "live",
    accountLabel,
    replacedDemo: existing?.mode === "demo",
  });
  return connectionId;
}
