/**
 * Every platform (store, marketplace or ad network) is reached through one
 * adapter with the same shape. The rest of the app never calls a platform API
 * directly, so adding a platform means adding one adapter.
 *
 * All money crossing this boundary is integer minor units in the business's currency.
 */

export type PlatformId = "shopify" | "amazon" | "noon" | "woocommerce" | "meta_ads" | "google_ads";
export type PlatformKind = "store" | "marketplace" | "ads";

export type PlatformInfo = {
  id: PlatformId;
  name: string;
  kind: PlatformKind;
  /** "launch" platforms come first, "next" platforms follow. */
  phase: "launch" | "next";
  color: string;
  /** Fees assumed when the platform API doesn't report them. */
  defaultFeeBps: number;
  defaultFeeFixed: number;
  /**
   * How a seller connects a real account: they sign in on the platform and approve
   * Sellmerge. `importReady` is false until Sellmerge can read that platform's data.
   * `ask` is the one thing we need first (which store), never a key or password.
   */
  connect: {
    importReady: boolean;
    ask?: { key: "shop" | "url"; label: string; placeholder: string };
  };
};

export type RemoteListing = {
  externalId: string;
  meta?: Record<string, unknown>;
  sku: string;
  title: string;
  priceMinor: number;
  stock: number;
  unitsSold30d: number;
  feeBps?: number;
  feeFixedMinor?: number;
  unitCostMinor?: number;
  /** Listings with the same pool share stock. Defaults to one pool per connection. */
  inventoryPool?: string;
  status?: "active" | "inactive";
  /** Units sold per day, oldest first, ending today (YYYY-MM-DD). Optional. */
  daily?: { day: string; units: number }[];
};

export type RemoteAd = {
  externalId: string;
  meta?: Record<string, unknown>;
  sku: string | null;
  name: string;
  status: "active" | "paused";
  dailyBudgetMinor: number;
  spend30dMinor: number;
  revenue30dMinor: number;
  conversions30d: number;
};

export type SyncResult = {
  accountLabel: string;
  listings: RemoteListing[];
  ads: RemoteAd[];
};

export type ActionType = "set_price" | "set_stock" | "pause_ad" | "resume_ad" | "set_ad_budget";

export type ApplyRequest = {
  type: ActionType;
  externalId: string;
  meta: Record<string, unknown>;
  params: { priceMinor?: number; stock?: number; budgetMinor?: number };
  /** Report 0-100 while the change is applied. */
  onProgress: (pct: number) => void | Promise<void>;
};

export interface PlatformAdapter {
  /** Check the credentials work; return a label for the account. */
  verify(): Promise<string>;
  /** Pull listings, ads and last-30-day sales. */
  sync(): Promise<SyncResult>;
  /** Apply one absolute change (set, never increment). Throws PlatformError on failure. */
  apply(req: ApplyRequest): Promise<void>;
}

/** Thrown by adapters. `retryable` errors (timeouts, rate limits, 5xx) are retried by the queue. */
export class PlatformError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = "PlatformError";
  }
}

/** Shared HTTP helper for adapters: maps status codes to retryable or permanent errors. */
export async function platformFetch(platformName: string, url: string, init: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  } catch (err) {
    throw new PlatformError(`${platformName} could not be reached: ${(err as Error).message}`, true);
  }
  if (res.ok) return res;
  const body = (await res.text().catch(() => "")).slice(0, 300);
  const retryable = res.status === 429 || res.status >= 500;
  const reason =
    res.status === 401 || res.status === 403
      ? "access was refused. Check the connection's credentials and permissions"
      : `returned ${res.status}`;
  throw new PlatformError(`${platformName} ${reason}${body ? `: ${body}` : ""}`, retryable);
}
