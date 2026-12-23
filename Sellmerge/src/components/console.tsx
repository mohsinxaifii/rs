import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";

/*
 * The building blocks of the console look. Server-safe: no hooks.
 *   Screen   black display for the figures that matter
 *   Readout  a labelled figure on a screen
 *   Meter    LED meter, the only chart style besides sales lines
 *   Led      status light: on, off, bad
 *   Glyph    a page's icon, on a small screen
 */

export function Screen({
  label,
  status,
  action,
  className = "",
  children,
}: {
  label?: React.ReactNode;
  /** Shows whether the figures come from real accounts or demo data. */
  status?: "live" | "demo";
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`screen relative ${className}`}>
      {(label || status || action) && (
        <div className="flex items-center gap-3 px-5 pt-4">
          {label && <p className="text-[12.5px] text-screen-muted">{label}</p>}
          <div className="ml-auto flex items-center gap-3">
            {status && (
              <span className="flex items-center gap-1.5 text-[11.5px] text-screen-muted">
                <Led state={status === "live" ? "on" : "off"} />
                {status === "live" ? "Live" : "Demo data"}
              </span>
            )}
            {action}
          </div>
        </div>
      )}
      {children}
    </div>
  );
}

const READOUT_SIZE = {
  sm: "text-[20px]",
  md: "text-[30px]",
  lg: "text-[42px]",
  xl: "text-[56px] sm:text-[64px]",
} as const;

export function Readout({
  label,
  value,
  note,
  size = "md",
  tone,
  className = "",
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  note?: React.ReactNode;
  size?: keyof typeof READOUT_SIZE;
  tone?: "bad";
  className?: string;
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p className="truncate text-[12.5px] text-muted">{label}</p>
      <p className={`readout mt-2.5 truncate ${READOUT_SIZE[size]} ${tone === "bad" ? "text-bad" : "text-ink"}`}>{value}</p>
      {note && <div className="mt-2 truncate text-[12.5px] text-muted">{note}</div>}
    </div>
  );
}

type Tone = "ink" | "dim" | "bad";
const toneAttr = (t: Tone | undefined) => (t === "bad" ? "bad" : t === "dim" ? "dim" : "");

/** A row of segments; the lit ones switch on one after another when the page loads. */
export function Meter({
  value,
  max = 1,
  segments = 24,
  tone,
  height = 8,
  marker,
  className = "",
  label,
}: {
  value: number;
  max?: number;
  segments?: number;
  tone?: Tone;
  height?: number;
  /** A red tick at this fraction (0 to 1), e.g. the margin rule. */
  marker?: number;
  className?: string;
  label?: string;
}) {
  const frac = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const lit = value > 0 ? Math.max(1, Math.round(frac * segments)) : 0;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={`relative flex gap-[3px] ${className}`}
      style={{ height }}
    >
      {Array.from({ length: segments }, (_, i) => (
        <span
          key={i}
          className="seg flex-1"
          data-on={i < lit ? toneAttr(tone) : undefined}
          style={i < lit ? { animationDelay: `${120 + i * 26}ms` } : undefined}
        />
      ))}
      {marker !== undefined && (
        <span
          className="absolute -top-1 -bottom-1 w-[2px] rounded-full bg-bad"
          style={{ left: `calc(${Math.min(1, Math.max(0, marker)) * 100}% - 1px)` }}
          aria-hidden
        />
      )}
    </div>
  );
}

/** Several parts on one meter, e.g. where each sale's money goes. */
export function StackMeter({
  parts,
  segments = 40,
  height = 10,
  className = "",
  label,
}: {
  parts: { value: number; tone?: Tone }[];
  segments?: number;
  height?: number;
  className?: string;
  label?: string;
}) {
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0);
  const tones: (Tone | undefined | null)[] = [];
  let used = 0;
  parts.forEach((p, idx) => {
    const n =
      idx === parts.length - 1
        ? Math.max(0, Math.round((total > 0 ? 1 : 0) * segments) - used)
        : Math.round((Math.max(0, p.value) / Math.max(1, total)) * segments);
    for (let i = 0; i < n && used < segments; i++, used++) tones.push(p.tone ?? "ink");
  });
  while (tones.length < segments) tones.push(null);
  return (
    <div role="img" aria-label={label} className={`flex gap-[3px] ${className}`} style={{ height }}>
      {tones.map((t, i) => (
        <span
          key={i}
          className="seg flex-1"
          data-on={t === null ? undefined : toneAttr(t)}
          style={t === null ? undefined : { animationDelay: `${120 + i * 18}ms` }}
        />
      ))}
    </div>
  );
}

export function Led({ state = "on", blink = false }: { state?: "on" | "off" | "bad"; blink?: boolean }) {
  return <span className="led" data-state={state} data-blink={blink ? "" : undefined} aria-hidden />;
}

export function Glyph({ icon: Icon, size = 44 }: { icon: LucideIcon; size?: number }) {
  return (
    <span
      className="screen flex shrink-0 items-center justify-center rounded-[13px]"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Icon size={Math.round(size * 0.42)} strokeWidth={1.6} />
    </span>
  );
}

/** Up or down against the previous period. Never red: red is only for money lost. */
export function Delta({ pct, suffix }: { pct: number | null; suffix?: string }) {
  if (pct === null || !Number.isFinite(pct)) return <span className="text-muted">No earlier data</span>;
  const up = pct >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="num inline-flex items-center gap-0.5 text-ink-soft">
      <Icon size={14} strokeWidth={2} />
      {Math.abs(pct).toFixed(0)}%{suffix && <span className="ml-1 text-muted">{suffix}</span>}
    </span>
  );
}

/** A titled part of a page. No box: the content decides whether it needs one. */
export function Section({
  title,
  count,
  action,
  id,
  className = "",
  children,
}: {
  title: string;
  count?: number;
  action?: React.ReactNode;
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={`scroll-mt-20 ${className}`}>
      <div className="mb-3 flex min-h-8 items-center gap-2.5">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>
        {count !== undefined && (
          <span className="readout flex h-5 min-w-5 items-center justify-center rounded-md bg-ink px-1.5 text-[11px] text-canvas">
            {count}
          </span>
        )}
        {action && <div className="ml-auto flex items-center gap-2">{action}</div>}
      </div>
      {children}
    </section>
  );
}
