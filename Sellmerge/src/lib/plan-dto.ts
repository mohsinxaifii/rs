import { getPlan } from "./plans";
import { toMajor } from "./money";

/** A plan as the browser sees it: amounts in major units, ready to show and edit. */
export type PlanDTO = {
  id: string;
  summary: string;
  status: string;
  createdAt: string;
  actions: {
    id: string;
    platform: string;
    type: string;
    label: string;
    value: number | null;
    checkStatus: string;
    checkNote: string;
    status: string;
    progress: number;
    error: string | null;
  }[];
};

export async function planDTO(businessId: string, planId: string, currency: string): Promise<PlanDTO | null> {
  const view = await getPlan(businessId, planId);
  if (!view) return null;
  return {
    id: view.plan.id,
    summary: view.plan.summary,
    status: view.plan.status,
    createdAt: view.plan.createdAt.toISOString(),
    actions: view.actions.map((a) => ({
      id: a.id,
      platform: a.platform,
      type: a.type,
      label: a.label,
      value:
        a.params.priceMinor !== undefined
          ? toMajor(a.params.priceMinor, currency)
          : a.params.budgetMinor !== undefined
            ? toMajor(a.params.budgetMinor, currency)
            : (a.params.stock ?? null),
      checkStatus: a.checkStatus,
      checkNote: a.checkNote,
      status: a.status,
      progress: a.progress,
      error: a.error,
    })),
  };
}
