"use server";

import { redirect } from "next/navigation";
import { assertBusinessInOrg, requireCtx, selectBusiness } from "@/lib/auth";

export async function switchBusiness(form: FormData): Promise<void> {
  const ctx = await requireCtx();
  const id = String(form.get("businessId") ?? "");
  await assertBusinessInOrg(ctx, id);
  await selectBusiness(id);
  redirect("/overview");
}
