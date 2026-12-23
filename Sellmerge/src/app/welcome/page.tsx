import { requireCtx } from "@/lib/auth";
import { PLATFORMS } from "@/lib/platforms/registry";
import { Onboarding } from "./onboarding";

export default async function WelcomePage() {
  const ctx = await requireCtx();
  return (
    <Onboarding
      businessName={ctx.business.name}
      platforms={PLATFORMS.map((p) => ({ id: p.id, name: p.name, color: p.color, kind: p.kind }))}
    />
  );
}
