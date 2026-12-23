import { BRAND_LOGOS, FILE_LOGOS } from "@/lib/platforms/logos";
import { platformInfo } from "@/lib/platforms/registry";

/** Lettered fallback for platforms whose logo file we don't ship yet. */
const FALLBACK: Record<string, { glyph: string; color: string; font?: string }> = {
  amazon: { glyph: "a", color: "#111111" },
  noon: { glyph: "noon", color: "#111111" },
};

/** The platform's real logo on a white tile, like an app icon. */
export function PlatformIcon({ platform, size = 28 }: { platform: string; size?: number }) {
  const name = platformInfo(platform).name;
  const logo = BRAND_LOGOS[platform];
  const fb = FALLBACK[platform];
  const file = FILE_LOGOS[platform];
  return (
    <span
      title={name}
      role="img"
      aria-label={name}
      className="inline-flex shrink-0 items-center justify-center bg-white align-middle shadow-[0_0_0_1px_rgba(0,0,0,0.08)]"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.26), background: file?.bg }}
    >
      {file ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={file.src} alt="" style={{ width: size * file.scale, height: size * file.scale, objectFit: "contain" }} />
      ) : logo ? (
        <svg viewBox="0 0 24 24" style={{ width: size * (logo.scale ?? 0.6), height: size * (logo.scale ?? 0.6) }} aria-hidden>
          <path d={logo.path} fill={logo.color} />
        </svg>
      ) : (
        <span
          aria-hidden
          className="font-bold tracking-[-0.04em]"
          style={{
            color: fb?.color ?? "#111",
            fontSize: fb && fb.glyph.length > 2 ? size * 0.3 : size * 0.52,
            lineHeight: 1,
          }}
        >
          {fb?.glyph ?? name.charAt(0)}
        </span>
      )}
    </span>
  );
}

/** The same logo for use inside another SVG (x/y are the tile's top-left). */
export function PlatformIconSvg({ platform, x, y, size }: { platform: string; x: number; y: number; size: number }) {
  const logo = BRAND_LOGOS[platform];
  const fb = FALLBACK[platform];
  const file = FILE_LOGOS[platform];
  const inner = size * (file?.scale ?? logo?.scale ?? 0.6);
  return (
    <g>
      <rect x={x} y={y} width={size} height={size} rx={size * 0.26} fill={file?.bg ?? "#fff"} />
      {file ? (
        <image
          href={file.src}
          x={x + (size - inner) / 2}
          y={y + (size - inner) / 2}
          width={inner}
          height={inner}
          preserveAspectRatio="xMidYMid meet"
        />
      ) : logo ? (
        <svg x={x + (size - inner) / 2} y={y + (size - inner) / 2} width={inner} height={inner} viewBox="0 0 24 24">
          <path d={logo.path} fill={logo.color} />
        </svg>
      ) : (
        <text
          x={x + size / 2}
          y={y + size / 2}
          dominantBaseline="central"
          textAnchor="middle"
          fontWeight="700"
          fontSize={fb && fb.glyph.length > 2 ? size * 0.3 : size * 0.52}
          fill={fb?.color ?? "#111"}
          fontFamily="var(--font-ui)"
          letterSpacing="-0.04em"
        >
          {fb?.glyph ?? "?"}
        </text>
      )}
    </g>
  );
}

export function PlatformStack({ platforms, size = 22 }: { platforms: string[]; size?: number }) {
  return (
    <span className="inline-flex items-center">
      {platforms.map((p, i) => (
        <span key={p} style={{ marginLeft: i ? -6 : 0, borderRadius: Math.round(size * 0.26) + 2 }} className="ring-2 ring-paper">
          <PlatformIcon platform={p} size={size} />
        </span>
      ))}
    </span>
  );
}
