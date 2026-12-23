import { NextResponse } from "next/server";
import { getCtx } from "@/lib/auth";
import { appUrl, startConnect } from "@/lib/connectors/flow";

/** Send the seller to the platform to approve Sellmerge. */
export async function GET(req: Request, { params }: RouteContext<"/api/connect/[platform]/start">) {
  const { platform } = await params;
  const base = appUrl(req.url);
  const ctx = await getCtx();
  if (!ctx) return NextResponse.redirect(`${base}/login`);
  const q = new URL(req.url).searchParams;
  const extra: Record<string, string> = {};
  for (const k of ["shop", "url"]) {
    const v = q.get(k)?.trim();
    if (v) extra[k] = v;
  }
  try {
    return NextResponse.redirect(await startConnect(ctx, platform, extra, base));
  } catch (err) {
    const back = new URL(`${base}/platforms`);
    back.searchParams.set("connect", platform);
    back.searchParams.set("connect_error", (err as Error).message);
    return NextResponse.redirect(back);
  }
}
