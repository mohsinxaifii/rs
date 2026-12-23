import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Glyph } from "./console";
import { platformInfo } from "@/lib/platforms/registry";

/**
 * Every page opens the same way: its icon, its name, what it is for in one
 * line, and the one thing you can do here. `children` is for first-visit help.
 */
export function PageHeader({
  icon,
  title,
  purpose,
  subtitle,
  action,
  children,
}: {
  icon?: LucideIcon;
  title: string;
  purpose?: React.ReactNode;
  /** Older name for purpose. */
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const line = purpose ?? subtitle;
  return (
    <header className="mb-9">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-4">
        {icon && <Glyph icon={icon} />}
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[27px] leading-tight sm:text-[30px]">{title}</h1>
          {line && <p className="mt-1 text-[14.5px] text-muted">{line}</p>}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </div>
      {children}
    </header>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
      {action}
    </div>
  );
}

export function PlatformDot({ platform, className = "h-2 w-2" }: { platform: string; className?: string }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full ${className}`}
      style={{ background: platformInfo(platform).color }}
      title={platformInfo(platform).name}
      aria-hidden
    />
  );
}

export function PlatformTag({ platform, size = "sm" }: { platform: string; size?: "sm" | "md" }) {
  const info = platformInfo(platform);
  return (
    <span className={`inline-flex items-center gap-1.5 font-medium ${size === "md" ? "text-base" : "text-sm"}`}>
      <PlatformDot platform={platform} />
      {info.name}
    </span>
  );
}

const STATUS_STYLE: Record<string, string> = {
  done: "bg-good-soft text-good",
  safe: "bg-good-soft text-good",
  connected: "bg-good-soft text-good",
  active: "bg-good-soft text-good",
  running: "bg-warn-soft text-warn",
  queued: "bg-warn-soft text-warn",
  syncing: "bg-warn-soft text-warn",
  warning: "bg-warn-soft text-warn",
  pending: "bg-panel text-ink-soft",
  partial: "bg-warn-soft text-warn",
  paused: "bg-panel text-ink-soft",
  inactive: "bg-panel text-muted",
  failed: "bg-bad-soft text-bad",
  error: "bg-bad-soft text-bad",
  blocked: "bg-bad-soft text-bad",
  skipped: "bg-panel text-muted",
  rejected: "bg-panel text-muted",
};

const STATUS_LABEL: Record<string, string> = {
  pending: "Waiting for approval",
  queued: "Queued",
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`pill ${STATUS_STYLE[status] ?? "bg-panel text-ink-soft"}`}>
      {label ?? STATUS_LABEL[status] ?? status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="num mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Change({ pct, invert = false }: { pct: number | null; invert?: boolean }) {
  if (pct === null || !Number.isFinite(pct)) return <span className="text-xs text-muted">No earlier data</span>;
  const up = pct >= 0;
  const good = invert ? !up : up;
  return (
    <span className={`num text-xs font-medium ${good ? "text-good" : "text-bad"}`}>
      {up ? "▲" : "▼"} {Math.abs(pct).toFixed(1)}%<span className="font-normal text-muted"> vs previous 30 days</span>
    </span>
  );
}

export function EmptyState({
  title,
  body,
  href,
  cta,
  icon,
}: {
  title: string;
  body: string;
  href?: string;
  cta?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-line-strong px-6 py-16 text-center">
      {icon && <div className="screen mb-5 flex h-12 w-12 items-center justify-center rounded-[14px]">{icon}</div>}
      <p className="font-display text-[19px]">{title}</p>
      <p className="mt-1.5 max-w-sm text-[14px] text-muted">{body}</p>
      {href && cta && (
        <Link href={href} className="btn-primary mt-6">
          {cta}
        </Link>
      )}
    </div>
  );
}

export function timeAgo(date: Date | string | null): string {
  if (!date) return "never";
  const s = Math.round((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}
