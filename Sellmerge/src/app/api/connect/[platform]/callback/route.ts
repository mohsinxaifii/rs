import { NextResponse } from "next/server";
import { getCtx } from "@/lib/auth";
import { appUrl, finishCallback } from "@/lib/connectors/flow";

/** The seller returns here from the platform after approving (or declining) Sellmerge. */
export async function GET(req: Request, { params }: RouteContext<"/api/connect/[platform]/callback">) {
  const { platform } = await params;
  const base = appUrl(req.url);
  const ctx = await getCtx();
  if (!ctx) return NextResponse.redirect(`${base}/login`);
  const back = new URL(`${base}/platforms`);
  back.searchParams.set("connect", platform);
  try {
    back.searchParams.set("connected", await finishCallback(ctx, platform, new URL(req.url).searchParams, base));
  } catch (err) {
    back.searchParams.set("connect_error", (err as Error).message);
  }
  return NextResponse.redirect(back);
}
