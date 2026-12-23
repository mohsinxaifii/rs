/** The local demo account created by `npm run seed:demo`. */
export const DEMO_EMAIL = "demo@sellmerge.test";

/**
 * One-click demo login, so nobody has to type a password to look around.
 * On in development; in production only when SELLMERGE_DEMO_LOGIN=1, because
 * everyone who uses it shares one account.
 */
export function demoLoginEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.SELLMERGE_DEMO_LOGIN === "1";
}
