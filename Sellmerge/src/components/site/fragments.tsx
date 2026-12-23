import { ArrowUp, Check } from "lucide-react";
import { Led, Meter, StackMeter } from "@/components/console";
import { PlatformIcon } from "@/components/platform-icon";
import { PLATFORMS } from "@/lib/platforms/registry";

/*
 * Pieces of the real Sellmerge screens, drawn with the app's own components,
 * for the landing page. Illustrations only: hidden from screen readers, and
 * the text beside each one says what it shows.
 */

const MARGINS = [
  { id: "shopify", name: "Shopify", pct: 38 },
  { id: "amazon", name: "Amazon", pct: 17 },
  { id: "noon", name: "Noon", pct: 27 },
  { id: "woocommerce", name: "WooCommerce", pct: 35 },
];
const RULE = 20;

/** One product's real margin on each platform, and where one sale's money goes. */
export function MarginFragment() {
  const parts = [
    { label: "Product cost", value: 22 },
    { label: "Noon fees", value: 9.6 },
    { label: "Ads", value: 7.4 },
    { label: "Delivery", value: 4.8 },
  ];
  const keep = 60 - parts.reduce((a, p) => a + p.value, 0);
  return (
    <div aria-hidden className="screen p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-[15px] font-medium text-screen-ink">Black ceramic mug</p>
        <p className="text-[12px] text-screen-muted">Example store</p>
      </div>
      <p className="mt-1 text-[12.5px] text-screen-muted">Real margin after fees, ads and delivery. Your rule: {RULE}%</p>
      <ul className="mt-5 space-y-4">
        {MARGINS.map((m) => (
          <li key={m.id} className="grid grid-cols-[28px_minmax(0,1fr)_52px] items-center gap-3">
            <PlatformIcon platform={m.id} size={26} />
            <Meter value={m.pct} max={50} segments={25} height={7} tone={m.pct < RULE ? "bad" : undefined} marker={RULE / 50} />
            <span className={`readout text-right text-[15px] ${m.pct < RULE ? "text-bad" : "text-screen-ink"}`}>{m.pct}%</span>
          </li>
        ))}
      </ul>
      <div className="mt-6 border-t border-[#1f1f1f] pt-5">
        <p className="text-[12.5px] text-screen-muted">On Noon, from every AED 60 sale you keep</p>
        <p className="readout mt-2 text-[34px] text-screen-ink">
          <span className="mr-[0.22em] align-[0.42em] text-[0.42em] tracking-normal opacity-60">AED</span>
          {keep.toFixed(2)}
        </p>
        <StackMeter
          parts={[...parts.map((p) => ({ value: p.value, tone: "dim" as const })), { value: keep }]}
          segments={40}
          height={9}
          className="mt-4"
        />
        <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          {parts.map((p) => (
            <li key={p.label}>
              <span className="block text-[11.5px] text-screen-muted">{p.label}</span>
              <span className="readout mt-0.5 block text-[14px] text-screen-soft">{p.value.toFixed(2)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Step 1: every platform plugged in. */
export function ConnectFragment() {
  return (
    <div aria-hidden className="screen grid grid-cols-3 gap-x-2 gap-y-4 p-4">
      {PLATFORMS.map((p) => (
        <span key={p.id} className="flex flex-col items-center gap-2">
          <PlatformIcon platform={p.id} size={32} />
          <span className="flex items-center gap-1.5 text-[10.5px] text-screen-muted">
            <Led /> Connected
          </span>
        </span>
      ))}
    </div>
  );
}

/** Step 2: a request in plain words. */
export function AskFragment() {
  return (
    <div aria-hidden className="screen flex min-h-[132px] flex-col p-4">
      <p className="text-[14px] leading-snug text-screen-ink">
        Pause ads on anything that sells out this week
        <span className="ml-0.5 inline-block h-[1.05em] w-[2px] translate-y-[3px] bg-screen-ink" />
      </p>
      <span className="mt-auto flex h-8 w-8 items-center justify-center self-end rounded-full bg-screen-ink text-black">
        <ArrowUp size={15} />
      </span>
    </div>
  );
}

/** Step 3: the plan, each change checked against the seller's rules. */
export function ApproveFragment() {
  const rows: { platform: string; text: string; ok: boolean; note: string }[] = [
    { platform: "meta_ads", text: "Black mug Reels: pause", ok: true, note: "Within your rules" },
    { platform: "google_ads", text: "Black mug Shopping: pause", ok: true, note: "Within your rules" },
    { platform: "noon", text: "Coasters: AED 45 → 30", ok: false, note: "Blocked: over your 15% limit" },
  ];
  return (
    <div aria-hidden className="screen p-4">
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.text} className="flex items-start gap-2.5">
            <PlatformIcon platform={r.platform} size={22} />
            <span className="min-w-0">
              <span className="block truncate text-[12.5px] text-screen-ink">{r.text}</span>
              <span className={`mt-0.5 flex items-center gap-1.5 text-[11px] ${r.ok ? "text-screen-muted" : "text-bad"}`}>
                <Led state={r.ok ? "on" : "bad"} /> {r.note}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <span className="mt-4 flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-screen-ink text-[12.5px] font-medium text-black">
        <Check size={14} /> Approve 2 changes
      </span>
    </div>
  );
}

/** Step 4: every platform updating at once. */
export function RunFragment() {
  const rows = [
    { platform: "meta_ads", done: 1 },
    { platform: "google_ads", done: 1 },
    { platform: "shopify", done: 0.6 },
  ];
  return (
    <div aria-hidden className="screen space-y-4 p-4">
      {rows.map((r) => (
        <div key={r.platform} className="flex items-center gap-3">
          <PlatformIcon platform={r.platform} size={22} />
          <Meter value={r.done} max={1} segments={16} height={6} className="flex-1" />
          <span className="flex w-[62px] items-center justify-end gap-1 text-[11px] text-screen-muted">
            {r.done === 1 ? (
              <>
                <Check size={11} className="text-screen-ink" /> Done
              </>
            ) : (
              <>
                <Led blink /> Updating
              </>
            )}
          </span>
        </div>
      ))}
      <p className="border-t border-[#1f1f1f] pt-3 text-[11.5px] text-screen-muted">Written to your activity log</p>
    </div>
  );
}

/** The seller's limits, and a change they stopped. */
export function RulesFragment() {
  const rules = [
    { label: "Lowest margin", value: "20", unit: "%", meter: 20 / 50 },
    { label: "Largest price change", value: "15", unit: "%", meter: 15 / 50 },
    { label: "Running-low warning", value: "7", unit: "days", meter: 7 / 30 },
  ];
  return (
    <div aria-hidden className="rounded-[26px] border border-line bg-paper p-2">
      <div className="screen grid divide-y divide-[#1f1f1f] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {rules.map((r) => (
          <div key={r.label} className="p-5">
            <p className="text-[12px] text-screen-muted">{r.label}</p>
            <p className="mt-3 flex items-baseline gap-1.5">
              <span className="readout text-[40px] text-screen-ink">{r.value}</span>
              <span className="text-[13px] text-screen-muted">{r.unit}</span>
            </p>
            <Meter value={r.meter} max={1} segments={18} height={5} className="mt-4" />
          </div>
        ))}
      </div>
      <div className="flex items-start gap-3 px-4 pb-3 pt-4">
        <span className="mt-[5px]">
          <Led state="bad" />
        </span>
        <p className="text-[13px] leading-snug">
          <span className="font-medium">Blocked: Bamboo coasters on Noon, AED 45 → 30.</span>{" "}
          <span className="text-muted">A 33% change is more than your 15% limit.</span>
        </p>
      </div>
    </div>
  );
}

/** Autopilot's jobs, each with its own switch. */
export function AutopilotFragment() {
  const jobs = [
    { name: "Pause losing ads", note: "Paused 3 ads this month", on: true },
    { name: "Pause ads on low stock", note: "Watching 2 products", on: true },
    { name: "Hold my margin", note: "Off until you switch it on", on: false },
  ];
  return (
    <div aria-hidden className="screen divide-y divide-[#1f1f1f]">
      {jobs.map((j) => (
        <div key={j.name} className="flex items-center gap-4 px-5 py-4">
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-medium text-screen-ink">{j.name}</span>
            <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-screen-muted">
              <Led state={j.on ? "on" : "off"} blink={j.on} /> {j.note}
            </span>
          </span>
          <span
            className={`relative flex h-8 w-[68px] shrink-0 items-center rounded-full border ${
              j.on ? "border-screen-ink bg-screen-ink" : "border-[#2e2e2e] bg-[#161616]"
            }`}
          >
            <span className={`absolute text-[11px] font-semibold ${j.on ? "left-2.5 text-black" : "right-2.5 text-screen-muted"}`}>
              {j.on ? "On" : "Off"}
            </span>
            <span
              className={`absolute top-[3px] h-6 w-6 rounded-full ${j.on ? "translate-x-[39px] bg-black" : "translate-x-[3px] bg-screen-soft"}`}
            />
          </span>
        </div>
      ))}
    </div>
  );
}
