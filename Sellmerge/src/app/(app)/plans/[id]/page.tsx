import { ArrowLeft, Bot, ClipboardList } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PlanCard } from "@/components/plan-card";
import { PageHeader } from "@/components/ui";
import { requireCtx } from "@/lib/auth";
import { planDTO } from "@/lib/plan-dto";

export default async function PlanPage({ params }: PageProps<"/plans/[id]">) {
  const { id } = await params;
  const ctx = await requireCtx();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const plan = await planDTO(ctx.business.id, id, ctx.business.currency);
  if (!plan) notFound();
  const auto = plan.summary.startsWith("Autopilot");
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/overview" className="btn-ghost -ml-3 mb-4 px-3">
        <ArrowLeft size={15} /> Home
      </Link>
      <PageHeader
        icon={auto ? Bot : ClipboardList}
        title={auto ? "Autopilot plan" : "Plan"}
        purpose="Every change in it, checked against your rules. Nothing runs until it is approved."
      />
      <PlanCard initial={plan} />
    </div>
  );
}
