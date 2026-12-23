"use client";

import {
  Bot,
  ChevronsUpDown,
  History,
  House,
  LogOut,
  Menu,
  Package,
  Plug,
  Search,
  Settings,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { logout } from "@/app/actions/auth";
import { switchBusiness } from "@/app/actions/business";
import { AssistantProvider, useAssistant } from "./assistant";
import { CommandPalette } from "./command-palette";
import { ConnectSheet, openConnect, type ConnState } from "./connect-sheet";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme";

export type ShellProps = {
  user: { name: string; email: string };
  business: { id: string; name: string };
  businesses: { id: string; name: string }[];
  plan: { label: string; trial: boolean; daysLeft: number };
  pendingApprovals: number;
  autopilotOn: number;
  products: { id: string; name: string; sku: string }[];
  connections: ConnState[];
  connectable: string[];
};

const NAV = [
  { href: "/overview", label: "Home", icon: House },
  { href: "/chat", label: "Ask AI", icon: Sparkles },
  { href: "/products", label: "Products", icon: Package },
  { href: "/platforms", label: "Platforms", icon: Plug },
  { href: "/autopilot", label: "Autopilot", icon: Bot },
  { href: "/activity", label: "Activity", icon: History },
];

function Sidebar(props: ShellProps & { onNavigate?: () => void }) {
  const path = usePathname();
  const allDemo = props.connections.length > 0 && props.connections.every((c) => c.mode === "demo");
  const item = (href: string, label: string, Icon: typeof House, extra?: React.ReactNode) => {
    const active = path === href || path.startsWith(href + "/");
    return (
      <Link
        key={href}
        href={href}
        onClick={props.onNavigate}
        aria-current={active ? "page" : undefined}
        className={`flex h-10 items-center gap-3 rounded-[11px] px-3 text-[14.5px] transition-colors ${
          active ? "bg-paper font-medium text-ink ring-1 ring-line" : "text-ink-soft hover:bg-paper/60 hover:text-ink"
        }`}
      >
        <Icon size={17} strokeWidth={active ? 2 : 1.75} className={active ? "text-ink" : "text-muted"} />
        {label}
        {extra && <span className="ml-auto flex items-center">{extra}</span>}
      </Link>
    );
  };
  return (
    <div className="flex h-full flex-col gap-6 px-4 py-5">
      <Link href="/overview" className="px-2" onClick={props.onNavigate}>
        <Logo />
      </Link>

      {props.businesses.length > 1 ? (
        <form action={switchBusiness} className="relative">
          <select
            name="businessId"
            defaultValue={props.business.id}
            onChange={(e) => e.currentTarget.form?.requestSubmit()}
            className="h-10 w-full appearance-none rounded-[11px] border border-line bg-paper pl-3 pr-8 text-sm font-medium"
            aria-label="Business"
          >
            {props.businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <ChevronsUpDown size={14} className="pointer-events-none absolute right-3 top-3 text-muted" />
        </form>
      ) : (
        <div className="flex h-10 items-center gap-2.5 rounded-[11px] border border-line px-3">
          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-ink text-[10px] font-semibold text-canvas">
            {props.business.name.charAt(0).toUpperCase()}
          </span>
          <p className="truncate text-sm font-medium">{props.business.name}</p>
        </div>
      )}

      <nav className="flex flex-col gap-1" aria-label="Main">
        {NAV.map((n) =>
          item(
            n.href,
            n.label,
            n.icon,
            n.href === "/overview" && props.pendingApprovals > 0 ? (
              <span
                className="readout flex h-5 min-w-5 items-center justify-center rounded-md bg-ink px-1.5 text-[11px] text-canvas"
                title={`${props.pendingApprovals} waiting for your approval`}
              >
                {props.pendingApprovals}
              </span>
            ) : n.href === "/autopilot" ? (
              <span className="led" data-state={props.autopilotOn > 0 ? "on" : "off"} title={props.autopilotOn > 0 ? "On" : "Off"} />
            ) : n.href === "/platforms" && allDemo ? (
              <span className="text-[11.5px] text-muted">Demo</span>
            ) : null,
          ),
        )}
      </nav>

      <div className="mt-auto space-y-4">
        {item("/settings", "Settings", Settings)}
        {props.plan.trial && (
          <Link href="/settings#plan" className="screen block rounded-[14px] p-3.5" onClick={props.onNavigate}>
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-[12.5px] text-screen-muted">Free trial</span>
              <span className="readout text-[13px]">
                {Math.max(0, props.plan.daysLeft)} {props.plan.daysLeft === 1 ? "day" : "days"} left
              </span>
            </span>
            <span className="mt-3 flex h-1.5 gap-[3px]" aria-hidden>
              {Array.from({ length: 14 }, (_, i) => (
                <span key={i} className="seg flex-1" data-on={i < Math.max(0, props.plan.daysLeft) ? "" : undefined} />
              ))}
            </span>
            <span className="mt-3 block text-[13px] font-medium">Choose a plan</span>
          </Link>
        )}
        <div className="flex items-center gap-2.5 px-1">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line-strong text-[11px] font-semibold">
            {props.user.name
              .split(" ")
              .map((w) => w[0])
              .slice(0, 2)
              .join("")
              .toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-medium">{props.user.name}</p>
            <p className="truncate text-xs text-muted">{props.plan.label}</p>
          </div>
          <ThemeToggle />
          <form action={logout}>
            <button className="btn-ghost h-8 w-8 p-0" aria-label="Log out" title="Log out">
              <LogOut size={15} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function Topbar({ onMenu, connections }: { onMenu: () => void; connections: ConnState[] }) {
  const { open } = useAssistant();
  const live = connections.filter((c) => c.mode === "live").length;
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 bg-canvas/90 px-4 backdrop-blur lg:px-10">
      <button className="btn-ghost h-9 w-9 p-0 lg:hidden" onClick={onMenu} aria-label="Open menu">
        <Menu size={18} />
      </button>
      <button
        onClick={() => window.dispatchEvent(new Event("sm:command"))}
        className="flex h-10 w-full max-w-xs items-center gap-2.5 rounded-[11px] border border-line px-3 text-sm text-muted transition-colors hover:border-line-strong hover:text-ink-soft"
      >
        <Search size={15} />
        <span className="flex-1 text-left">Search</span>
        <span className="kbd hidden sm:inline-flex">⌘K</span>
      </button>
      <div className="ml-auto flex items-center gap-2">
        <button className="btn-outline hidden h-10 md:inline-flex" onClick={() => openConnect()}>
          <span className="led" data-state={live ? "on" : "off"} />
          {live ? `${live} platform${live === 1 ? "" : "s"} live` : "Connect a platform"}
        </button>
        <button className="btn-primary h-10" onClick={() => open()}>
          <Sparkles size={15} />
          <span className="hidden sm:inline">Ask Sellmerge</span>
          <span className="kbd hidden border-canvas/20 bg-canvas/10 text-canvas/70 md:inline-flex">⌘J</span>
        </button>
      </div>
    </header>
  );
}

export function AppShell(props: ShellProps & { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const fullBleed = usePathname().startsWith("/chat");
  const { children, ...shell } = props;
  return (
    <AssistantProvider>
      <div className="min-h-screen lg:grid lg:grid-cols-[244px_1fr]">
        <aside className="hidden border-r border-line bg-canvas lg:sticky lg:top-0 lg:block lg:h-screen">
          <Sidebar {...shell} />
        </aside>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-ink/30" onClick={() => setMobileOpen(false)} />
            <div className="animate-slide-in absolute inset-y-0 left-0 w-72 bg-canvas shadow-xl">
              <button
                className="btn-ghost absolute right-3 top-3 h-8 w-8 p-0"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
              >
                <X size={16} />
              </button>
              <Sidebar {...shell} onNavigate={() => setMobileOpen(false)} />
            </div>
          </div>
        )}
        <div className="min-w-0">
          <Topbar onMenu={() => setMobileOpen(true)} connections={shell.connections} />
          <main className={fullBleed ? "h-[calc(100vh-4rem)]" : "mx-auto max-w-[1180px] px-4 pt-6 pb-16 lg:px-10"}>
            {children}
          </main>
        </div>
      </div>
      <CommandPalette products={shell.products} />
      <ConnectSheet connections={shell.connections} connectable={shell.connectable} />
    </AssistantProvider>
  );
}
