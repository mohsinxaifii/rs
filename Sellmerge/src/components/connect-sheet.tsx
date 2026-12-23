"use client";

import { ArrowLeft, ArrowRight, Check, Clock, Loader2, Lock, Play, X } from "lucide-react";
import { Led } from "./console";
import { useActionState, useEffect, useState } from "react";
import { connectDemo, type ActionState } from "@/app/actions/platforms";
import { CONNECT_GUIDES } from "@/lib/platforms/guides";
import { PLATFORMS } from "@/lib/platforms/registry";
import type { PlatformInfo } from "@/lib/platforms/types";
import { PlatformIcon } from "./platform-icon";

export type ConnState = { platform: string; mode: string; accountLabel: string };

/** Open the connect window from anywhere, optionally on one platform. */
export function openConnect(platform?: string) {
  window.dispatchEvent(new CustomEvent("sm:connect", { detail: { platform } }));
}

export function ConnectButton({
  platform,
  className = "btn-primary",
  children,
}: {
  platform?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button type="button" className={className} onClick={() => openConnect(platform)}>
      {children}
    </button>
  );
}

export function ConnectSheet({ connections, connectable }: { connections: ConnState[]; connectable: string[] }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const byPlatform = new Map(connections.map((c) => [c.platform, c]));

  useEffect(() => {
    const onOpen = (e: Event) => {
      const p = (e as CustomEvent<{ platform?: string }>).detail?.platform ?? null;
      setSelected(p);
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("sm:connect", onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("sm:connect", onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (!open) return null;
  const info = selected ? PLATFORMS.find((p) => p.id === selected) : null;
  const live = connections.filter((c) => c.mode === "live").length;

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto p-4 pt-[8vh]">
      <div className="animate-fade absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setOpen(false)} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Connect a platform"
        className="animate-rise relative w-full max-w-[640px] rounded-[26px] border border-line-strong bg-paper p-2.5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.8)]"
      >
        <div className="flex items-center gap-2 px-3 pb-3 pt-2">
          {info && (
            <button className="btn-ghost h-8 w-8 p-0" onClick={() => setSelected(null)} aria-label="Back to all platforms">
              <ArrowLeft size={16} />
            </button>
          )}
          <p className="flex-1 text-[14px] font-medium">{info ? `Connect ${info.name}` : "Connect a platform"}</p>
          <button className="btn-ghost h-8 w-8 p-0" onClick={() => setOpen(false)} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        {!info ? (
          <>
            <div className="screen grid grid-cols-2 gap-1.5 p-1.5 sm:grid-cols-3">
              {PLATFORMS.map((p) => {
                const c = byPlatform.get(p.id);
                const canLive = connectable.includes(p.id);
                const state = c?.mode === "live" ? "live" : c ? "demo" : canLive ? "ready" : "soon";
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelected(p.id)}
                    className="flex flex-col items-center gap-3 rounded-[14px] border border-transparent px-3 pb-4 pt-5 transition-colors hover:border-[#2e2e2e] hover:bg-[#111]"
                  >
                    <PlatformIcon platform={p.id} size={44} />
                    <span className="text-[13.5px] font-medium text-screen-ink">{p.name}</span>
                    <span className="flex items-center gap-1.5 text-[11.5px] text-screen-muted">
                      <Led state={state === "live" ? "on" : "off"} blink={state === "ready"} />
                      {state === "live" ? "Live" : state === "demo" ? (canLive ? "Demo, can go live" : "Demo data") : state === "ready" ? "Ready to connect" : "Coming soon"}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="flex items-center justify-center gap-2 px-4 pb-3 pt-4 text-center text-[12.5px] text-muted">
              <Lock size={12} />
              {live
                ? `${live} real account${live === 1 ? "" : "s"} connected. You sign in on each platform; we never see your password.`
                : "You sign in on each platform and approve Sellmerge. We never see your password."}
            </p>
          </>
        ) : (
          <PlatformConnect
            key={info.id}
            info={info}
            conn={byPlatform.get(info.id) ?? null}
            canLive={connectable.includes(info.id)}
            onDone={() => setOpen(false)}
          />
        )}
      </div>
    </div>
  );
}

function PlatformConnect({
  info,
  conn,
  canLive,
  onDone,
}: {
  info: PlatformInfo;
  conn: ConnState | null;
  canLive: boolean;
  onDone: () => void;
}) {
  const guide = CONNECT_GUIDES[info.id];
  const ask = info.connect.ask;
  const [leaving, setLeaving] = useState(false);
  const [demoState, demoAction, demoPending] = useActionState<ActionState, FormData>(connectDemo, undefined);

  useEffect(() => {
    if (demoState?.ok) {
      const t = setTimeout(onDone, 1400);
      return () => clearTimeout(t);
    }
  }, [demoState, onDone]);

  return (
    <div>
      <div className="screen flex items-center gap-4 p-5">
        <PlatformIcon platform={info.id} size={52} />
        <div className="min-w-0 flex-1">
          <p className="font-display text-[22px] leading-none text-screen-ink">{info.name}</p>
          <p className="mt-2 flex items-center gap-1.5 text-[12.5px] text-screen-muted">
            <Led state={conn?.mode === "live" ? "on" : "off"} />
            {conn?.mode === "live"
              ? `Live, connected to ${conn.accountLabel}`
              : conn
                ? "On demo data"
                : canLive
                  ? "Not connected"
                  : "Real connection coming soon"}
          </p>
        </div>
      </div>

      <div className="px-4 pb-4 pt-5 sm:px-5">
        {canLive ? (
          <form method="get" action={`/api/connect/${info.id}/start`} onSubmit={() => setLeaving(true)}>
            <ol className="space-y-3">
              {guide.steps.map((s, i) => (
                <li key={i} className="flex gap-3 text-[13.5px] text-ink-soft">
                  <span className="readout flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line-strong text-[11px] text-ink">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{s}</span>
                </li>
              ))}
            </ol>
            {ask && (
              <div className="mt-5">
                <label className="label" htmlFor={`c-${info.id}-${ask.key}`}>
                  {ask.label}
                </label>
                <input
                  className="input h-11"
                  id={`c-${info.id}-${ask.key}`}
                  name={ask.key}
                  placeholder={ask.placeholder}
                  autoComplete="url"
                  required
                />
              </div>
            )}
            <button className="btn-primary mt-4 h-11 w-full gap-2" disabled={leaving}>
              {leaving ? <Loader2 size={15} className="animate-spin" /> : <PlatformIcon platform={info.id} size={20} />}
              {leaving ? `Opening ${info.name}…` : conn?.mode === "live" ? `Reconnect with ${info.name}` : `Connect with ${info.name}`}
              {!leaving && <ArrowRight size={15} />}
            </button>
            <p className="mt-2.5 text-center text-[12.5px] text-muted">
              {conn?.mode === "demo"
                ? `Your real account replaces the demo data for ${info.name}.`
                : "You approve what Sellmerge can see and change, and can remove access any time."}
            </p>
          </form>
        ) : conn?.mode === "live" ? (
          <p className="flex items-center gap-2 text-[13.5px]">
            <Check size={16} /> Your real {info.name} account is connected and syncing.
          </p>
        ) : (
          <div className="flex gap-3">
            <Clock size={16} className="mt-0.5 shrink-0 text-muted" />
            <p className="text-[13.5px] text-ink-soft">{guide.pending}</p>
          </div>
        )}

        {!conn && (
          <form action={demoAction} className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <input type="hidden" name="platform" value={info.id} />
            <p className="min-w-0 flex-1 text-[13px] text-muted">
              {canLive ? "Not ready yet? Look around with demo data." : "Meanwhile, try it with realistic demo data."}
            </p>
            <button className="btn-outline" disabled={demoPending || !!demoState?.ok}>
              {demoPending ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
              Use demo data
            </button>
          </form>
        )}
        {demoState?.error && <p className="mt-3 text-[13px] text-bad">{demoState.error}</p>}
        {demoState?.ok && <p className="mt-3 text-[13px] text-ink">{demoState.ok}</p>}
      </div>
    </div>
  );
}
