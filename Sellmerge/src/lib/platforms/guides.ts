import type { PlatformId } from "./types";

/** What connecting looks like for the seller, step by step. No keys, no passwords. */
export const CONNECT_GUIDES: Record<PlatformId, { steps: string[]; pending: string }> = {
  shopify: {
    steps: [
      "Enter your store's address.",
      "Shopify opens and asks you to approve Sellmerge.",
      "You come straight back here, and your products start importing.",
    ],
    pending: "One-click Shopify sign-in is being switched on.",
  },
  woocommerce: {
    steps: [
      "Enter your store's web address.",
      "Your WordPress admin opens and asks you to approve Sellmerge.",
      "You come straight back here, and your products start importing.",
    ],
    pending: "One-click WooCommerce sign-in is being switched on.",
  },
  amazon: {
    steps: [],
    pending:
      "Amazon only lets approved Selling Partner developers connect to seller accounts. Once Sellmerge is approved, you'll connect by signing in to Amazon.",
  },
  noon: {
    steps: [],
    pending: "Noon opens its seller API to approved partners. Once Sellmerge is approved, you'll connect with your Noon account.",
  },
  meta_ads: {
    steps: [],
    pending: "Once Meta approves the Sellmerge app, you'll connect by signing in with Facebook and picking your ad account.",
  },
  google_ads: {
    steps: [],
    pending: "Once Google approves Sellmerge's Ads API access, you'll connect by signing in with Google and picking your ad account.",
  },
};
