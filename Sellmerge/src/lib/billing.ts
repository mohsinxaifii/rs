/** Plans, their limits and monthly prices. Checkout is not wired up yet. */

export type PlanId = "trial" | "starter" | "growth" | "agency";

/** The currency plan prices are set in. */
export const PRICE_CURRENCY = "AED";

export const PLANS: Record<
  PlanId,
  {
    name: string;
    businesses: number;
    platformsPerBusiness: number;
    tasks: boolean;
    blurb: string;
    /** Monthly price in minor units of PRICE_CURRENCY; null for the free trial. */
    priceMinor: number | null;
    /** Who the plan is for, in one line. */
    audience: string;
    /** What's included, for the pricing page. */
    features: string[];
  }
> = {
  trial: {
    name: "Free trial",
    businesses: 1,
    platformsPerBusiness: Infinity,
    tasks: true,
    blurb: "14 days. Connect and try it on real data, then pick a plan to continue.",
    priceMinor: null,
    audience: "Everything in Growth for 14 days.",
    features: ["Starts on demo data", "Connect your platforms any time"],
  },
  starter: {
    name: "Starter",
    businesses: 1,
    platformsPerBusiness: 2,
    tasks: false,
    blurb: "1 business, 2 platforms. Answers, alerts and daily report.",
    priceMinor: 17_900,
    audience: "For sellers on one or two platforms who want clear numbers.",
    features: [
      "1 business, up to 2 platforms",
      "Merged products and real profit",
      "Leak alerts and a daily report",
      "Ask Sellmerge about your numbers",
    ],
  },
  growth: {
    name: "Growth",
    businesses: 1,
    platformsPerBusiness: Infinity,
    tasks: true,
    blurb: "1 business, all platforms. Adds tasks across every platform.",
    priceMinor: 47_900,
    audience: "For sellers who want Sellmerge to make the changes too.",
    features: [
      "1 business, all 6 platforms",
      "Changes on every platform from one request",
      "Autopilot jobs inside your rules",
      "Everything in Starter",
    ],
  },
  agency: {
    name: "Agency",
    businesses: 25,
    platformsPerBusiness: Infinity,
    tasks: true,
    blurb: "Several client businesses. Adds client accounts and team access.",
    priceMinor: 127_900,
    audience: "For agencies and groups running several brands.",
    features: ["Up to 25 businesses", "All 6 platforms for each", "Team access", "Everything in Growth"],
  },
};

export function planOf(id: string) {
  return PLANS[(id as PlanId) in PLANS ? (id as PlanId) : "trial"];
}

export function trialDaysLeft(trialEndsAt: Date): number {
  return Math.max(0, Math.ceil((trialEndsAt.getTime() - Date.now()) / 86400_000));
}

/** A trial that has ended can still read data but can't run tasks. */
export function canRunTasks(org: { plan: string; trialEndsAt: Date }): boolean {
  if (org.plan === "trial") return trialDaysLeft(org.trialEndsAt) > 0;
  return planOf(org.plan).tasks;
}
