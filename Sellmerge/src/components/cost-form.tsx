"use client";

import { useActionState } from "react";
import { updateCosts, type CostState } from "@/app/actions/products";

export function CostForm({
  productId,
  unitCost,
  deliveryCost,
  currency,
}: {
  productId: string;
  unitCost: number;
  deliveryCost: number;
  currency: string;
}) {
  const [state, action, pending] = useActionState<CostState, FormData>(updateCosts, undefined);
  return (
    <form action={action} className="grid grid-cols-2 gap-3">
      <input type="hidden" name="productId" value={productId} />
      <div>
        <label className="label" htmlFor="unitCost">
          Cost per unit
        </label>
        <input
          className="input"
          id="unitCost"
          name="unitCost"
          type="number"
          step="0.01"
          min="0"
          defaultValue={unitCost}
        />
      </div>
      <div>
        <label className="label" htmlFor="deliveryCost">
          Delivery per order
        </label>
        <input
          className="input"
          id="deliveryCost"
          name="deliveryCost"
          type="number"
          step="0.01"
          min="0"
          defaultValue={deliveryCost}
        />
      </div>
      <button className="btn-outline col-span-2 h-10" disabled={pending}>
        {pending ? "Saving…" : `Save costs in ${currency}`}
      </button>
      {state?.error && <p className="col-span-2 text-sm text-bad">{state.error}</p>}
      {state?.ok && <p className="col-span-2 text-sm text-ink-soft">{state.ok}</p>}
    </form>
  );
}
