import { decryptJson } from "../secrets";
import { DemoAdapter } from "./demo";
import { platformInfo } from "./registry";
import { ShopifyAdapter, type ShopifyCredentials } from "./shopify";
import { PlatformError, type PlatformAdapter, type PlatformId } from "./types";
import { WooCommerceAdapter, type WooCredentials } from "./woocommerce";

export type ConnectionLike = {
  platform: string;
  mode: string;
  credentialsEnc: string | null;
};

/** Live adapter from plain credentials (used when connecting, before they are stored). */
export function liveAdapter(platform: PlatformId, creds: Record<string, string>, currency: string): PlatformAdapter {
  switch (platform) {
    case "shopify":
      return new ShopifyAdapter(creds as ShopifyCredentials, currency);
    case "woocommerce":
      return new WooCommerceAdapter(creds as WooCredentials, currency);
    default:
      throw new PlatformError(`Importing from ${platformInfo(platform).name} isn't available yet.`, false);
  }
}

export function adapterFor(conn: ConnectionLike, currency: string): PlatformAdapter {
  const platform = conn.platform as PlatformId;
  if (conn.mode === "demo") return new DemoAdapter(platform, currency);
  if (!conn.credentialsEnc) throw new PlatformError("This connection has no stored credentials. Reconnect it.", false);
  return liveAdapter(platform, decryptJson<Record<string, string>>(conn.credentialsEnc), currency);
}

export function supportsLive(platform: PlatformId): boolean {
  return platformInfo(platform).connect.importReady;
}

export { PLATFORMS, platformInfo, isPlatformId, KIND_LABEL } from "./registry";
export type { PlatformId, PlatformInfo, ActionType } from "./types";
export { PlatformError } from "./types";
