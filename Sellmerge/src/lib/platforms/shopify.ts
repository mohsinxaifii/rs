import { toMajor, toMinor } from "../money";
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
 * Shopify Admin GraphQL API, authenticated with an Admin API access token.
 * Scopes needed: read_products, write_products, read_orders, read_inventory.
 * Public-app OAuth (so sellers install from the Shopify App Store) comes next.
 */

export type ShopifyCredentials = { shop: string; accessToken: string };

const API_VERSION = process.env.SHOPIFY_API_VERSION ?? "2026-10";

export function normalizeShopDomain(input: string): string {
  const host = input
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(host)) {
    throw new PlatformError("Enter the store's myshopify.com domain, for example your-store.myshopify.com.", false);
  }
  return host;
}

type GqlResponse<T> = { data?: T; errors?: { message: string; extensions?: { code?: string } }[] };

export class ShopifyAdapter implements PlatformAdapter {
  private shop: string;

  constructor(
    private creds: ShopifyCredentials,
    private currency: string,
  ) {
    this.shop = normalizeShopDomain(creds.shop);
  }

  private async gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const res = await platformFetch("Shopify", `https://${this.shop}/admin/api/${API_VERSION}/graphql.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": this.creds.accessToken },
      body: JSON.stringify({ query, variables }),
    });
    const json = (await res.json()) as GqlResponse<T>;
    if (json.errors?.length) {
      const throttled = json.errors.some((e) => e.extensions?.code === "THROTTLED");
      throw new PlatformError(`Shopify: ${json.errors.map((e) => e.message).join("; ")}`, throttled);
    }
    if (!json.data) throw new PlatformError("Shopify returned no data", true);
    return json.data;
  }

  async verify(): Promise<string> {
    const data = await this.gql<{ shop: { name: string; currencyCode: string } }>("{ shop { name currencyCode } }");
    if (data.shop.currencyCode !== this.currency) {
      throw new PlatformError(
        `This Shopify store sells in ${data.shop.currencyCode}, but this business uses ${this.currency}. Connect it to a business with the same currency.`,
        false,
      );
    }
    return data.shop.name;
  }

  async sync(): Promise<SyncResult> {
    const accountLabel = await this.verify();
    const sold = await this.unitsSoldByVariant();
    const info = platformInfo("shopify");
    const listings: RemoteListing[] = [];

    type Page = {
      products: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: {
          id: string;
          title: string;
          status: string;
          variants: {
            nodes: {
              id: string;
              sku: string | null;
              title: string;
              price: string;
              inventoryQuantity: number | null;
              inventoryItem: { unitCost: { amount: string } | null } | null;
            }[];
          };
        }[];
      };
    };

    let cursor: string | null = null;
    do {
      const page: Page = await this.gql<Page>(
        `query Products($cursor: String) {
          products(first: 50, after: $cursor) {
            pageInfo { hasNextPage endCursor }
            nodes {
              id title status
              variants(first: 100) {
                nodes { id sku title price inventoryQuantity inventoryItem { unitCost { amount } } }
              }
            }
          }
        }`,
        { cursor },
      );
      for (const p of page.products.nodes) {
        for (const v of p.variants.nodes) {
          const multi = p.variants.nodes.length > 1;
          listings.push({
            externalId: v.id,
            meta: { productId: p.id },
            sku: v.sku?.trim() ?? "",
            title: multi ? `${p.title} · ${v.title}` : p.title,
            priceMinor: toMinor(Number(v.price), this.currency),
            stock: v.inventoryQuantity ?? 0,
            unitsSold30d: sold.get(v.id) ?? 0,
            feeBps: info.defaultFeeBps,
            feeFixedMinor: toMinor(info.defaultFeeFixed, this.currency),
            unitCostMinor: v.inventoryItem?.unitCost
              ? toMinor(Number(v.inventoryItem.unitCost.amount), this.currency)
              : undefined,
            status: p.status === "ACTIVE" ? "active" : "inactive",
          });
        }
      }
      cursor = page.products.pageInfo.hasNextPage ? page.products.pageInfo.endCursor : null;
    } while (cursor);

    return { accountLabel, listings, ads: [] };
  }

  private async unitsSoldByVariant(): Promise<Map<string, number>> {
    type Page = {
      orders: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        nodes: { lineItems: { nodes: { quantity: number; variant: { id: string } | null }[] } }[];
      };
    };
    const since = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
    const sold = new Map<string, number>();
    let cursor: string | null = null;
    do {
      const page: Page = await this.gql<Page>(
        `query Orders($cursor: String, $q: String) {
          orders(first: 100, after: $cursor, query: $q) {
            pageInfo { hasNextPage endCursor }
            nodes { lineItems(first: 100) { nodes { quantity variant { id } } } }
          }
        }`,
        { cursor, q: `created_at:>=${since} -status:cancelled` },
      );
      for (const o of page.orders.nodes) {
        for (const li of o.lineItems.nodes) {
          if (li.variant) sold.set(li.variant.id, (sold.get(li.variant.id) ?? 0) + li.quantity);
        }
      }
      cursor = page.orders.pageInfo.hasNextPage ? page.orders.pageInfo.endCursor : null;
    } while (cursor);
    return sold;
  }

  async apply(req: ApplyRequest): Promise<void> {
    await req.onProgress(10);
    if (req.type !== "set_price" || req.params.priceMinor === undefined) {
      throw new PlatformError(`Shopify can't do "${req.type}" from Sellmerge yet.`, false);
    }
    const productId = req.meta.productId;
    if (typeof productId !== "string")
      throw new PlatformError("Listing is missing its Shopify product id; sync again.", false);

    const data = await this.gql<{
      productVariantsBulkUpdate: { userErrors: { field: string[] | null; message: string }[] };
    }>(
      `mutation SetPrice($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
        productVariantsBulkUpdate(productId: $productId, variants: $variants) {
          userErrors { field message }
        }
      }`,
      {
        productId,
        variants: [{ id: req.externalId, price: toMajor(req.params.priceMinor, this.currency).toFixed(2) }],
      },
    );
    const errs = data.productVariantsBulkUpdate.userErrors;
    if (errs.length) throw new PlatformError(`Shopify: ${errs.map((e) => e.message).join("; ")}`, false);
    await req.onProgress(100);
  }
}
