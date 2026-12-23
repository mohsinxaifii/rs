"use client";

import { Clock, Loader2, Play, RefreshCw, Unplug } from "lucide-react";
import { useActionState } from "react";
import { connectDemo, disconnect, syncNow, type ActionState } from "@/app/actions/platforms";
import { openConnect } from "./connect-sheet";
import type { PlatformInfo } from "@/lib/platforms/types";
import { PlatformIcon } from "./platform-icon";

type Conn = {
  id: string;
  mode: string;
  accountLabel: string;
  status: string;
  lastError: string | null;
  lastSynced: string;
  listings: number;
  ads: number;
} | null;

export function PlatformCard({
  info,
  conn,
  kindLabel,
  canConnect,
}: {
  info: PlatformInfo;
  conn: Conn;
  kindLabel: string;
  canConnect: boolean;
}) {
  const [demoState, demoAction, demoPending] = useActionState<ActionState, FormData>(connectDemo, undefined);
  const [discState, discAction, discPending] = useActionState<ActionState, FormData>(disconnect, undefined);
  const message = demoState ?? discState;
  const canGoLive = canConnect;
  const count = conn ? (info.kind === "ads" ? conn.ads : conn.listings) : 0;

  return (
    <div className={`flex flex-col rounded-[20px] border bg-paper p-5 transition-colors ${conn ? "border-line" : "border-dashed border-line-strong"}`}>
      <div className="flex items-center gap-3.5">
        <span className={conn ? "" : "opacity-50 grayscale"}>
          <PlatformIcon platform={info.id} size={44} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-medium">{info.name}</p>
          <p className="text-[12.5px] text-muted">{kindLabel}</p>
        </div>
        <StatusBadge conn={conn} />
      </div>

      {conn ? (
        <>
          <div className="mt-6 flex items-end justify-between gap-4">
            <div>
              <p className="readout text-[34px]">{count}</p>
              <p className="mt-2 text-[12.5px] text-muted">{info.kind === "ads" ? "ads tracked" : "listings in sync"}</p>
            </div>
            <div className="min-w-0 text-right text-[12.5px]">
              <p className="truncate text-ink-soft">{conn.accountLabel || "Connected"}</p>
              <p className="text-muted">Synced {conn.lastSynced}</p>
            </div>
          </div>
          {conn.status === "error" && (
            <p className="mt-4 rounded-[10px] bg-bad-soft px-3 py-2 text-[13px] text-bad">{conn.lastError}</p>
          )}
          {conn.mode === "demo" &&
            (canGoLive ? (
              <button type="button" onClick={() => openConnect(info.id)} className="btn-primary mt-5 h-10 w-full">
                <PlatformIcon platform={info.id} size={18} /> Connect your {info.name} account
              </button>
            ) : (
              <p className="mt-5 flex items-center gap-2 rounded-[10px] bg-panel px-3 py-2.5 text-[12.5px] text-muted">
                <Clock size={13} /> Real {info.name} connection coming soon
              </p>
            ))}
          <div className="mt-4 flex gap-1 border-t border-line pt-3">
            <form action={syncNow}>
              <input type="hidden" name="connectionId" value={conn.id} />
              <button className="btn-ghost h-8 px-2.5 text-[13px]">
                <RefreshCw size={13} className={conn.status === "syncing" ? "animate-spin" : ""} /> Sync now
              </button>
            </form>
            <form
              action={discAction}
              onSubmit={(e) => {
                if (!confirm(`Disconnect ${info.name}? Its listings and ads are removed from Sellmerge (nothing changes on ${info.name}).`))
                  e.preventDefault();
              }}
            >
              <input type="hidden" name="connectionId" value={conn.id} />
              <button className="btn-ghost h-8 px-2.5 text-[13px]" disabled={discPending}>
                <Unplug size={13} /> Disconnect
              </button>
            </form>
          </div>
        </>
      ) : (
        <div className="mt-6 flex flex-1 flex-col">
          <div className="mt-auto grid gap-2">
            {canGoLive && (
              <button type="button" className="btn-primary h-10" onClick={() => openConnect(info.id)}>
                <PlatformIcon platform={info.id} size={18} /> Connect with {info.name}
              </button>
            )}
            <form action={demoAction}>
              <input type="hidden" name="platform" value={info.id} />
              <button className={`${canGoLive ? "btn-ghost h-9 text-[13px]" : "btn-outline h-10"} w-full`} disabled={demoPending}>
                {demoPending ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
                {demoPending ? "Adding demo data…" : "Try it with demo data"}
              </button>
            </form>
            {!canGoLive && (
              <p className="flex items-center justify-center gap-1.5 text-[12px] text-muted">
                <Clock size={12} /> Real connection coming soon
              </p>
            )}
          </div>
        </div>
      )}
      {message?.error && (
        <p className="mt-3 text-sm text-bad" role="alert">
          {message.error}
        </p>
      )}
      {message?.ok && <p className="mt-3 text-sm text-ink-soft">{message.ok}</p>}
    </div>
  );
}

function StatusBadge({ conn }: { conn: Conn }) {
  const [state, text, blink] = !conn
    ? (["none", "Not connected", false] as const)
    : conn.status === "error"
      ? (["bad", "Needs you", false] as const)
      : conn.status === "syncing"
        ? (["on", "Syncing", true] as const)
        : conn.mode === "live"
          ? (["on", "Live", false] as const)
          : (["off", "Demo", false] as const);
  return (
    <span className={`flex shrink-0 items-center gap-1.5 text-[12.5px] ${state === "bad" ? "text-bad" : "text-muted"}`}>
      {state !== "none" && <span className="led" data-state={state} data-blink={blink ? "" : undefined} />}
      {text}
    </span>
  );
}
