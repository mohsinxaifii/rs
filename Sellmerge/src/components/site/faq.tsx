import { Plus } from "lucide-react";

/** Questions that open in place. Native details/summary, so the keyboard works out of the box. */
export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="divide-y divide-line border-y border-line">
      {items.map((i) => (
        <details key={i.q} className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 rounded-lg py-5 text-[16px] font-medium [&::-webkit-details-marker]:hidden">
            {i.q}
            <Plus size={18} className="shrink-0 text-muted transition-transform duration-200 group-open:rotate-45" aria-hidden />
          </summary>
          <p className="max-w-[62ch] pb-6 text-[15px] leading-relaxed text-ink-soft">{i.a}</p>
        </details>
      ))}
    </div>
  );
}
