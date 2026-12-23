import { LogoMark } from "./logo";

/** Sellmerge's presence: its mark on a small screen, with a light that blinks while it works. */
export function Orb({ size = 56, thinking = false }: { size?: number; thinking?: boolean }) {
  return (
    <span
      className="screen relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.3) }}
      aria-hidden
    >
      <LogoMark className="text-screen-ink [--logo-stroke:#000]" style={{ width: size * 0.46, height: size * 0.46 }} />
      <span className="absolute" style={{ top: size * 0.12, right: size * 0.12 }}>
        <span className="led block" data-state="on" data-blink={thinking ? "" : undefined} style={{ width: Math.max(4, size * 0.09), height: Math.max(4, size * 0.09) }} />
      </span>
    </span>
  );
}
