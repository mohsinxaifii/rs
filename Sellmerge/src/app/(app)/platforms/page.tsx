import { eq, sql } from "drizzle-orm";
import { MousePointerClick, Plug, RefreshCw, ShieldCheck } from "lucide-react";
import { ConnectButton } from "@/components/connect-sheet";
import { Readout, Screen, Section } from "@/components/console";
import { CountUp } from "@/components/count-up";
import { HowItWorks } from "@/components/how-it-works";
import { PlatformCard } from "@/components/platform-card";
import { PlatformIcon } from "@/components/platform-icon";
import { PageHeader, timeAgo } from "@/components/ui";
import { db, schema } from "@/db";
import { requireCtx } from "@/lib/auth";
import { connectablePlatforms } from "@/lib/connectors/flow";
import { KIND_LABEL, PLATFORMS } from "@/lib/platforms";
import type { PlatformInfo } from "@/lib/platforms/types";

const GROUPS: { kind: PlatformInfo["kind"]; title: string }[] = [
  { kind: "store", title: "Your stores" },
  { kind: "marketplace", title: "Marketplaces" },
  { kind: "ads", title: "Ad accounts" },
];

export default async function PlatformsPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string; connect?: string; connected?: string; connect_error?: string }>;
}) {
  const ctx = await requireCtx();
  const { connect, connected: connectedTo, connect_error } = await searchParams;
  const connectable = connectablePlatforms();
  const connectName = connect && PLATFORMS.find((p) => p.id === connect)?.name;
  const conns = await db
    .select({
      conn: schema.connections,
      listings: sql<number>`(SELECT count(*)::int FROM listings l WHERE l.connection_id = connections.id AND l.status = 'active')`,
      ads: sql<number>`(SELECT count(*)::int FROM ads a WHERE a.connection_id = connections.id)`,
    })
    .from(schema.connections)
    .where(eq(schema.connections.businessId, ctx.business.id));
  const byPlatform = new Map(conns.map((c) => [c.conn.platform, c]));
  const listings = conns.reduce((s, c) => s + c.listings, 0);
  const ads = conns.reduce((s, c) => s + c.ads, 0);
  const lastSync = conns
    .map((c) => c.conn.lastSyncedAt)
    .filter((d): d is Date => !!d)
    .sort((a, b) => b.getTime() - a.getTime())[0];
  const live = conns.filter((c) => c.conn.mode === "live").length;

  return (
    <>
      {connectName && (connectedTo || connect_error) && (
        <div
          role={connect_error ? "alert" : "status"}
          className={`animate-rise mb-8 flex items-center gap-4 rounded-[20px] border p-4 ${connect_error ? "border-bad/40 bg-bad-soft" : "border-line-strong bg-paper"}`}
        >
          <PlatformIcon platform={connect!} size={36} />
          <p className="flex-1 text-sm">
            {connect_error ? (
              <>
                <span className="font-medium text-bad">{connectName} wasn&apos;t connected.</span>{" "}
                <span className="text-ink-soft">{connect_error}</span>
              </>
            ) : (
              <>
                <span className="font-medium">{connectName} is connected to {connectedTo}.</span>{" "}
                <span className="text-muted">Your products are importing now.</span>
              </>
            )}
          </p>
        </div>
      )}

      <PageHeader
        icon={Plug}
        title="Platforms"
        purpose="Connect your stores, marketplaces and ad accounts."
        action={
          <ConnectButton className="btn-primary h-10">
            <Plug size={15} /> {live ? "Connect another" : "Connect a platform"}
          </ConnectButton>
        }
      >
        <HowItWorks
          id="platforms"
          steps={[
            { icon: <MousePointerClick size={16} />, text: "Pick a platform, click Connect" },
            { icon: <ShieldCheck size={16} />, text: "Approve Sellmerge on that platform" },
            { icon: <RefreshCw size={16} />, text: "Products and ads sync in minutes" },
          ]}
        />
      </PageHeader>

      {/* The patch bay: every platform, and whether it's plugged in. */}
      <Screen label="Connections" status={live ? "live" : conns.length ? "demo" : undefined}>
        <div className="grid grid-cols-3 gap-y-6 px-5 pt-6 sm:grid-cols-6">
          {PLATFORMS.map((p) => {
            const c = byPlatform.get(p.id);
            const state = !c ? "none" : c.conn.status === "error" ? "bad" : c.conn.mode === "live" ? "on" : "off";
            return (
              <div key={p.id} className="flex flex-col items-center gap-3 text-center">
                <span className={c ? "" : "opacity-30 grayscale"}>
                  <PlatformIcon platform={p.id} size={44} />
                </span>
                <span className="h-6 w-px bg-[#2a2a2a]" aria-hidden />
                <span className="flex items-center gap-1.5 text-[12px] text-screen-muted">
                  {state !== "none" && <span className="led" data-state={state} />}
                  {state === "on" ? "Live" : state === "off" ? "Demo" : state === "bad" ? "Needs you" : "Not connected"}
                </span>
              </div>
            );
          })}
        </div>
        <div className="mx-5 mt-6 grid grid-cols-3 gap-6 border-t border-[#1f1f1f] py-5">
          <Readout label="Listings in sync" value={<CountUp value={listings} />} />
          <Readout label="Ads tracked" value={<CountUp value={ads} />} />
          <Readout label="Last sync" value={lastSync ? timeAgo(lastSync) : "Never"} size="md" />
        </div>
      </Screen>

      <div className="mt-12 space-y-12">
        {GROUPS.map((g) => {
          const list = PLATFORMS.filter((p) => p.kind === g.kind);
          const n = list.filter((p) => byPlatform.has(p.id)).length;
          return (
            <Section
              key={g.kind}
              title={g.title}
              action={
                <span className="text-[12.5px] text-muted">
                  {n} of {list.length} connected
                </span>
              }
            >
              <div className="grid gap-3 md:grid-cols-2">
                {list.map((info) => {
                  const c = byPlatform.get(info.id);
                  return (
                    <PlatformCard
                      key={info.id}
                      info={info}
                      kindLabel={KIND_LABEL[info.kind]}
                      canConnect={connectable.includes(info.id)}
                      conn={
                        c
                          ? {
                              id: c.conn.id,
                              mode: c.conn.mode,
                              accountLabel: c.conn.accountLabel,
                              status: c.conn.status,
                              lastError: c.conn.lastError,
                              lastSynced: timeAgo(c.conn.lastSyncedAt),
                              listings: c.listings,
                              ads: c.ads,
                            }
                          : null
                      }
                    />
                  );
                })}
              </div>
            </Section>
          );
        })}
      </div>
    </>
  );
}
