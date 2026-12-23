import { LogoMark } from "./logo";
import { PlatformIconSvg } from "./platform-icon";

/**
 * The idea of the product in one picture: every platform flows into one place.
 * Lines carry a moving pulse; connected platforms are lit, the rest are dim.
 */
const NODES = [
  { id: "shopify", label: "Shopify", glyph: "S" },
  { id: "amazon", label: "Amazon", glyph: "a" },
  { id: "noon", label: "Noon", glyph: "n" },
  { id: "woocommerce", label: "WooCommerce", glyph: "W" },
  { id: "meta_ads", label: "Meta Ads", glyph: "M" },
  { id: "google_ads", label: "Google Ads", glyph: "G" },
];

export function MergeVisual({ connected }: { connected: string[] }) {
  const W = 430;
  const H = 260;
  const cx = 360;
  const cy = H / 2;
  const gap = H / NODES.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Your platforms flowing into Sellmerge">
      <defs>
        <radialGradient id="sm-core-glow">
          <stop offset="0" stopColor="var(--ink)" stopOpacity="0.18" />
          <stop offset="1" stopColor="var(--ink)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={cx} cy={cy} r="70" fill="url(#sm-core-glow)" className="sm-breathe" />
      <g className="sm-orbit" style={{ transformOrigin: `${cx}px ${cy}px` }}>
        <circle cx={cx} cy={cy} r="52" fill="none" stroke="var(--line-strong)" strokeDasharray="1 5" />
        <circle cx={cx + 52} cy={cy} r="2" fill="var(--ink)" />
      </g>
      <circle cx={cx} cy={cy} r="64" fill="none" stroke="var(--line)" />
      {NODES.map((n, i) => {
        const y = gap * i + gap / 2;
        const on = connected.includes(n.id);
        const d = `M134,${y} C240,${y} 250,${cy} ${cx - 30},${cy}`;
        return (
          <g key={n.id} style={{ opacity: on ? 1 : 0.4 }}>
            <path d={d} fill="none" stroke="var(--line-strong)" strokeWidth="1" />
            {on && (
              <path
                d={d}
                fill="none"
                stroke="var(--ink)"
                strokeWidth="1.5"
                strokeLinecap="round"
                className="sm-flow"
                style={{ animationDelay: `${i * 0.35}s` }}
              />
            )}
            <PlatformIconSvg platform={n.id} x={92} y={y - 14} size={28} />
            <text x="84" y={y + 4} textAnchor="end" fontSize="10.5" fill="var(--muted)" fontFamily="var(--font-ui)">
              {n.label}
            </text>
            <circle cx="134" cy={y} r="2.5" fill={on ? "var(--ink)" : "var(--line-strong)"} />
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r="30" fill="var(--paper)" stroke="var(--line-strong)" />
      <circle cx={cx} cy={cy} r="30" fill="none" stroke="var(--ink)" strokeOpacity="0.5" className="sm-ring" />
      <foreignObject x={cx - 14} y={cy - 14} width="28" height="28">
        <LogoMark className="h-7 w-7 text-ink [--logo-stroke:var(--paper)]" />
      </foreignObject>
    </svg>
  );
}
