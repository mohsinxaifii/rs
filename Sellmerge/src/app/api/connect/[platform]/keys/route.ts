import { acceptWooKeys } from "@/lib/connectors/flow";

/**
 * WooCommerce posts the API keys its approval screen created for Sellmerge here.
 * No session: the request comes from the seller's store, and is matched to the
 * sign-in by its single-use state value.
 */
export async function POST(req: Request, { params }: RouteContext<"/api/connect/[platform]/keys">) {
  const { platform } = await params;
  if (platform !== "woocommerce") return Response.json({ error: "Not found" }, { status: 404 });
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Expected JSON" }, { status: 400 });
  }
  try {
    await acceptWooKeys(body);
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 400 });
  }
}
