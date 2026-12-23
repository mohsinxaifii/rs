import { currencyDecimals, toMajor, toMinor } from "../money";
import { platformInfo } from "./registry";
import {
  PlatformError,
  platformFetch,
  type ApplyRequest,
  type PlatformAdapter,
  type RemoteListing,
  type SyncResult,
} from "./types";

/**
 * WooCommerce REST API v3 with a consumer key and secret (Read/Write).
 * Simple products only for now; variable products' variations come next.
 */

export type WooCredentials = { url: string; consumerKey: string; consumerSecret: string };

type WooProduct = {
  id: number;
  name: string;
  sku: string;
  type: string;
  status: string;
  price: string;
  regular_price: string;
  sale_price: string;
  on_sale: boolean;
  manage_stock: boolean;
  stock_quantity: number | null;
};

type WooOrder = { status: string; line_items: { product_id: number; quantity: number }[] };

export function normalizeWooUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new PlatformError("Enter the full store address, for example https://yourstore.com.", false);
  }
  if (url.protocol !== "https:" && url.hostname !== "localhost") {
    throw new PlatformError("The store must use https so the API keys stay private.", false);
  }
  return url.origin + url.pathname.replace(/\/$/, "");
}

export class WooCommerceAdapter implements PlatformAdapter {
  private base: string;
  private auth: string;

  constructor(
    creds: WooCredentials,
    private currency: string,
  ) {
    this.base = `${normalizeWooUrl(creds.url)}/wp-json/wc/v3`;
    this.auth = "Basic " + Buffer.from(`${creds.consumerKey}:${creds.consumerSecret}`).toString("base64");
  }

  private async call<T>(path: string, init: RequestInit = {}): Promise<{ body: T; res: Response }> {
    const res = await platformFetch("WooCommerce", `${this.base}${path}`, {
      ...init,
      headers: { Authorization: this.auth, "Content-Type": "application/json", ...init.headers },
    });
    return { body: (await res.json()) as T, res };
  }

  private async all<T>(path: string): Promise<T[]> {
    const out: T[] = [];
    for (let page = 1; ; page++) {
      const sep = path.includes("?") ? "&" : "?";
      const { body, res } = await this.call<T[]>(`${path}${sep}per_page=100&page=${page}`);
      out.push(...body);
      const totalPages = Number(res.headers.get("X-WP-TotalPages") ?? "1");
      if (page >= totalPages || body.length === 0) return out;
    }
  }

  async verify(): Promise<string> {
    const { body } = await this.call<{ value: string }>("/settings/general/woocommerce_currency");
    if (body.value !== this.currency) {
      throw new PlatformError(
        `This store sells in ${body.value}, but this business uses ${this.currency}. Connect it to a business with the same currency.`,
        false,
      );
    }
    return new URL(this.base).hostname;
  }

  async sync(): Promise<SyncResult> {
    const accountLabel = await this.verify();
    const info = platformInfo("woocommerce");
    const after = new Date(Date.now() - 30 * 86400_000).toISOString();
    const orders = await this.all<WooOrder>(`/orders?after=${encodeURIComponent(after)}`);
    const sold = new Map<number, number>();
    for (const o of orders) {
      if (!["processing", "completed", "on-hold"].includes(o.status)) continue;
      for (const li of o.line_items) sold.set(li.product_id, (sold.get(li.product_id) ?? 0) + li.quantity);
    }

    const products = await this.all<WooProduct>("/products?type=simple");
    const listings: RemoteListing[] = products.map((p) => ({
      externalId: String(p.id),
      meta: { onSale: p.on_sale },
      sku: p.sku.trim(),
      title: p.name,
      priceMinor: toMinor(Number(p.price || p.regular_price || 0), this.currency),
      stock: p.manage_stock ? (p.stock_quantity ?? 0) : 0,
      unitsSold30d: sold.get(p.id) ?? 0,
      feeBps: info.defaultFeeBps,
      feeFixedMinor: toMinor(info.defaultFeeFixed, this.currency),
      status: p.status === "publish" ? "active" : "inactive",
    }));
    return { accountLabel, listings, ads: [] };
  }

  async apply(req: ApplyRequest): Promise<void> {
    await req.onProgress(10);
    let body: Record<string, unknown>;
    if (req.type === "set_price" && req.params.priceMinor !== undefined) {
      const price = toMajor(req.params.priceMinor, this.currency).toFixed(currencyDecimals(this.currency));
      // A product on sale shows its sale price, so that is the one to change.
      body = req.meta.onSale ? { sale_price: price } : { regular_price: price };
    } else if (req.type === "set_stock" && req.params.stock !== undefined) {
      body = { manage_stock: true, stock_quantity: req.params.stock };
    } else {
      throw new PlatformError(`WooCommerce can't do "${req.type}".`, false);
    }
    await this.call(`/products/${encodeURIComponent(req.externalId)}`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
    await req.onProgress(100);
  }
}
