/** The mark: several lines that merge into one, which is what Sellmerge does with platforms. */
export function LogoMark({ className = "h-6 w-6", style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" aria-hidden>
      <rect width="24" height="24" rx="6" fill="currentColor" />
      <path
        d="M5 7.5c4 0 5 4.5 9 4.5M5 16.5c4 0 5-4.5 9-4.5M5 12h9m0 0h5"
        stroke="var(--logo-stroke, #fff)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Logo({ inverted = false }: { inverted?: boolean }) {
  return (
    <span
      className={`font-display inline-flex items-center gap-2 text-[17px] ${inverted ? "text-white" : "text-ink"}`}
      style={inverted ? ({ "--logo-stroke": "#09090a" } as React.CSSProperties) : undefined}
    >
      <LogoMark className={`h-7 w-7 ${inverted ? "" : "[--logo-stroke:var(--paper)]"}`} />
      Sellmerge
    </span>
  );
}
