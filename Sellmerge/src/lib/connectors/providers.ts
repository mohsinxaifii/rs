import crypto from "node:crypto";
import { PlatformError, type PlatformId } from "../platforms/types";
import { normalizeShopDomain, ShopifyAdapter } from "../platforms/shopify";
import { normalizeWooUrl } from "../platforms/woocommerce";

/**
 * Sellmerge's own connectors: the seller signs in on the platform and approves
 * Sellmerge, and we receive access to their account. Sellers never paste keys.
 *
 * Each platform needs Sellmerge registered as an app there; its client id and
 * secret come from the environment (see .env.example). WooCommerce needs no
 * registration, only a public https address for the store to send its keys to.
 */

export type Completed = { creds: Record<string, string>; accountLabel: string };

export type Provider = {
  /** True when this server has what the platform needs to run the sign-in. */
  configured(): boolean;
  /** Where to send the seller to approve Sellmerge. */
  authorizeUrl(a: { state: string; redirectUri: string; appUrl: string; extra: Record<string, string> }): string;
  /** Turn the platform's callback into stored access. Not used by WooCommerce, which posts keys instead. */
  complete?(a: { query: URLSearchParams; redirectUri: string; extra: Record<string, string>; currency: string }): Promise<Completed>;
};

const env = (k: string) => process.env[k]?.trim() || "";

async function postForm(url: string, body: Record<string, string>): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams(body),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new PlatformError(`Sign-in failed (${res.status}). Try connecting again.`, false);
  return json;
}

// Shopify ------------------------------------------------------------------

const SHOPIFY_SCOPES = "read_products,write_products,read_inventory,write_inventory,read_orders";

/** Shopify signs its callback with the app secret; reject anything that doesn't match. */
export function shopifyHmacValid(query: URLSearchParams, secret: string): boolean {
  const hmac = query.get("hmac") ?? "";
  const entries = [...query.entries()]
    .filter(([k]) => k !== "hmac" && k !== "signature")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  // Shopify's own libraries sign the URL-encoded form; accept the plain form too.
  const candidates = [new URLSearchParams(entries).toString(), entries.map(([k, v]) => `${k}=${v}`).join("&")];
  return candidates.some((message) => {
    const digest = crypto.createHmac("sha256", secret).update(message).digest("hex");
    return hmac.length === digest.length && crypto.timingSafeEqual(Buffer.from(hmac), Buffer.from(digest));
  });
}

const shopify: Provider = {
  configured: () => !!(env("SHOPIFY_CLIENT_ID") && env("SHOPIFY_CLIENT_SECRET")),
  authorizeUrl: ({ state, redirectUri, extra }) => {
    const shop = normalizeShopDomain(extra.shop ?? "");
    const q = new URLSearchParams({
      client_id: env("SHOPIFY_CLIENT_ID"),
      scope: SHOPIFY_SCOPES,
      redirect_uri: redirectUri,
      state,
    });
    return `https://${shop}/admin/oauth/authorize?${q}`;
  },
  complete: async ({ query, extra, currency }) => {
    if (!shopifyHmacValid(query, env("SHOPIFY_CLIENT_SECRET"))) {
      throw new PlatformError("Shopify's reply couldn't be verified. Try connecting again.", false);
    }
    const shop = normalizeShopDomain(query.get("shop") ?? "");
    if (shop !== normalizeShopDomain(extra.shop ?? "")) {
      throw new PlatformError("Shopify replied for a different store. Try connecting again.", false);
    }
    const code = query.get("code");
    if (!code) throw new PlatformError("Shopify didn't approve the connection.", false);
    const res = await fetch(`https://${shop}/admin/oauth/access_token`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ client_id: env("SHOPIFY_CLIENT_ID"), client_secret: env("SHOPIFY_CLIENT_SECRET"), code }),
    });
    const json = (await res.json().catch(() => ({}))) as { access_token?: string; scope?: string };
    if (!res.ok || !json.access_token) throw new PlatformError("Shopify didn't give access. Try connecting again.", false);
    const creds = { shop, accessToken: json.access_token, scope: json.scope ?? "" };
    const accountLabel = await new ShopifyAdapter(creds, currency).verify();
    return { creds, accountLabel };
  },
};

// WooCommerce ----------------------------------------------------------------
// WooCommerce's own approval screen creates API keys for Sellmerge and posts them
// to /api/connect/woocommerce/keys. That address must be public and https.

const woocommerce: Provider = {
  configured: () => env("APP_URL").startsWith("https://"),
  authorizeUrl: ({ state, appUrl, extra }) => {
    const store = normalizeWooUrl(extra.url ?? "");
    const q = new URLSearchParams({
      app_name: "Sellmerge",
      scope: "read_write",
      user_id: state,
      return_url: `${appUrl}/api/connect/woocommerce/callback`,
      callback_url: `${appUrl}/api/connect/woocommerce/keys`,
    });
    return `${store}/wc-auth/v1/authorize?${q}`;
  },
};

// Amazon (Selling Partner API, Login with Amazon) ------------------------------

const amazon: Provider = {
  configured: () => !!(env("AMAZON_SPAPI_APP_ID") && env("AMAZON_LWA_CLIENT_ID") && env("AMAZON_LWA_CLIENT_SECRET")),
  authorizeUrl: ({ state, redirectUri }) => {
    const q = new URLSearchParams({ application_id: env("AMAZON_SPAPI_APP_ID"), state, redirect_uri: redirectUri });
    // Draft (not yet published) apps must ask for the beta consent screen.
    if (env("AMAZON_SPAPI_DRAFT") === "1") q.set("version", "beta");
    const host = env("AMAZON_SELLER_CENTRAL") || "https://sellercentral.amazon.ae";
    return `${host}/apps/authorize/consent?${q}`;
  },
  complete: async ({ query, redirectUri }) => {
    const code = query.get("spapi_oauth_code");
    const seller = query.get("selling_partner_id") ?? "";
    if (!code) throw new PlatformError("Amazon didn't approve the connection.", false);
    const json = await postForm("https://api.amazon.com/auth/o2/token", {
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: env("AMAZON_LWA_CLIENT_ID"),
      client_secret: env("AMAZON_LWA_CLIENT_SECRET"),
    });
    if (typeof json.refresh_token !== "string") throw new PlatformError("Amazon didn't give access.", false);
    return { creds: { refreshToken: json.refresh_token, sellingPartnerId: seller }, accountLabel: `Amazon seller ${seller}` };
  },
};

// Meta Ads (Facebook Login for Business) -------------------------------------

const graph = () => `https://graph.facebook.com/${env("META_GRAPH_VERSION") || "v23.0"}`;

const meta_ads: Provider = {
  configured: () => !!(env("META_APP_ID") && env("META_APP_SECRET")),
  authorizeUrl: ({ state, redirectUri }) => {
    const q = new URLSearchParams({
      client_id: env("META_APP_ID"),
      redirect_uri: redirectUri,
      state,
      response_type: "code",
      scope: "ads_read,ads_management,business_management",
    });
    return `https://www.facebook.com/${env("META_GRAPH_VERSION") || "v23.0"}/dialog/oauth?${q}`;
  },
  complete: async ({ query, redirectUri }) => {
    const code = query.get("code");
    if (!code) throw new PlatformError("Meta didn't approve the connection.", false);
    const base = { client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET") };
    const short = (await (
      await fetch(`${graph()}/oauth/access_token?${new URLSearchParams({ ...base, redirect_uri: redirectUri, code })}`)
    ).json()) as { access_token?: string };
    if (!short.access_token) throw new PlatformError("Meta didn't give access.", false);
    // Swap for a long-lived token (about 60 days) so syncs keep working.
    const long = (await (
      await fetch(
        `${graph()}/oauth/access_token?${new URLSearchParams({ ...base, grant_type: "fb_exchange_token", fb_exchange_token: short.access_token })}`,
      )
    ).json()) as { access_token?: string; expires_in?: number };
    const token = long.access_token ?? short.access_token;
    const me = (await (await fetch(`${graph()}/me?fields=name&access_token=${encodeURIComponent(token)}`)).json()) as {
      name?: string;
    };
    const expiresAt = long.expires_in ? String(Date.now() + long.expires_in * 1000) : "";
    return { creds: { accessToken: token, expiresAt }, accountLabel: me.name ?? "Meta ad account" };
  },
};

// Google Ads -----------------------------------------------------------------

const google_ads: Provider = {
  configured: () =>
    !!(env("GOOGLE_ADS_CLIENT_ID") && env("GOOGLE_ADS_CLIENT_SECRET") && env("GOOGLE_ADS_DEVELOPER_TOKEN")),
  authorizeUrl: ({ state, redirectUri }) => {
    const q = new URLSearchParams({
      client_id: env("GOOGLE_ADS_CLIENT_ID"),
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "https://www.googleapis.com/auth/adwords",
      access_type: "offline",
      prompt: "consent",
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
  },
  complete: async ({ query, redirectUri }) => {
    const code = query.get("code");
    if (!code) throw new PlatformError("Google didn't approve the connection.", false);
    const json = await postForm("https://oauth2.googleapis.com/token", {
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: env("GOOGLE_ADS_CLIENT_ID"),
      client_secret: env("GOOGLE_ADS_CLIENT_SECRET"),
    });
    if (typeof json.refresh_token !== "string") throw new PlatformError("Google didn't give lasting access.", false);
    return { creds: { refreshToken: json.refresh_token }, accountLabel: "Google Ads" };
  },
};

export const PROVIDERS: Partial<Record<PlatformId, Provider>> = { shopify, woocommerce, amazon, meta_ads, google_ads };
