/**
 * Money is stored as integer minor units (fils, cents) in the business's
 * currency. Convert only at the edges: user input, AI tool input, display.
 */

const decimalsCache = new Map<string, number>();

export function currencyDecimals(currency: string): number {
  let d = decimalsCache.get(currency);
  if (d === undefined) {
    d = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
    decimalsCache.set(currency, d);
  }
  return d;
}

export function toMinor(major: number, currency: string): number {
  return Math.round(major * 10 ** currencyDecimals(currency));
}

export function toMajor(minor: number, currency: string): number {
  return minor / 10 ** currencyDecimals(currency);
}

export function formatMoney(
  minor: number,
  currency: string,
  opts: { compact?: boolean; round?: boolean } = {},
): string {
  const major = opts.round ? Math.round(toMajor(minor, currency)) : toMajor(minor, currency);
  const whole = Number.isInteger(major);
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    notation: opts.compact ? "compact" : "standard",
    minimumFractionDigits: whole && !opts.compact ? 0 : undefined,
  }).format(major);
}

/** Plain number for display next to a currency label, e.g. "60" or "62.50". */
export function formatAmount(minor: number, currency: string): string {
  const major = toMajor(minor, currency);
  return Number.isInteger(major) ? String(major) : major.toFixed(currencyDecimals(currency));
}

/** Basis points: 2000 = 20%. */
export function bpsToPct(bps: number): number {
  return bps / 100;
}

export function pctToBps(pct: number): number {
  return Math.round(pct * 100);
}

/** value * bps / 10000, rounded to the nearest minor unit. */
export function applyBps(minor: number, bps: number): number {
  return Math.round((minor * bps) / 10000);
}
