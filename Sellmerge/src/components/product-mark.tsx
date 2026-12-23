/** A product without a photo still gets a face: its initials on a small screen. */
export function ProductMark({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name
    .replace(/\(.*?\)/g, "")
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
  return (
    <span
      className="screen readout relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size, fontSize: size * 0.34, borderRadius: Math.round(size * 0.3) }}
      aria-hidden
    >
      {initials}
    </span>
  );
}
