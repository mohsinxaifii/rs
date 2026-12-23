"use client";

import { Mail, MessageCircle, Minus, Plus } from "lucide-react";
import { useActionState, useState } from "react";
import { addBusiness, saveRules, type SettingsState } from "@/app/actions/settings";
import { Meter } from "./console";

type RulesValues = {
  minMarginPct: number;
  maxPriceChangePct: number;
  lowStockDays: number;
  notes: string;
  reportChannel: string;
  reportContact: string;
  reportHour: number;
};

function Message({ state }: { state: SettingsState }) {
  if (state?.error)
    return (
      <p className="text-[13px] text-bad" role="alert">
        {state.error}
      </p>
    );
  if (state?.ok) return <p className="text-[13px] text-ink-soft">{state.ok}</p>;
  return null;
}

/** A settings section: a name, what it is for, then its controls. */
export function SettingsHead({ title, purpose }: { title: string; purpose: string }) {
  return (
    <div className="mb-4">
      <h2 className="font-display text-[19px] leading-tight">{title}</h2>
      <p className="mt-1 max-w-2xl text-[13.5px] text-muted">{purpose}</p>
    </div>
  );
}

export function RulesForm({ values, currency, canEdit }: { values: RulesValues; currency: string; canEdit: boolean }) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveRules, undefined);
  const [channel, setChannel] = useState(values.reportChannel);
  return (
    <form action={action}>
      <fieldset disabled={!canEdit} className="space-y-14">
        <section id="rules" className="scroll-mt-24">
          <SettingsHead
            title="Your rules"
            purpose="The AI and Autopilot work inside these. Any change that breaks one is blocked, even after you approve it."
          />
          <div className="screen grid divide-y divide-[#1f1f1f] md:grid-cols-3 md:divide-x md:divide-y-0">
            <Dial
              id="minMarginPct"
              title="Lowest margin"
              help="No price may push your margin under this."
              suffix="%"
              step={0.5}
              min={0}
              max={90}
              scale={50}
              value={values.minMarginPct}
            />
            <Dial
              id="maxPriceChangePct"
              title="Largest price change"
              help="The most one change may move a price."
              suffix="%"
              step={0.5}
              min={1}
              max={100}
              scale={50}
              value={values.maxPriceChangePct}
            />
            <Dial
              id="lowStockDays"
              title="Running-low warning"
              help="Warn when stock will last less than this."
              suffix="days"
              step={1}
              min={1}
              max={90}
              scale={30}
              value={values.lowStockDays}
            />
          </div>
        </section>

        <section id="notes" className="scroll-mt-24">
          <SettingsHead title="Notes for Sellmerge" purpose="In your own words. Read before every chat and every plan." />
          <textarea
            className="input min-h-28 rounded-2xl p-4 text-[14px] leading-relaxed"
            id="notes"
            name="notes"
            aria-label="Notes for Sellmerge"
            defaultValue={values.notes}
            placeholder={`For example: never discount the pour-over set. Keep Amazon prices at least 2 ${currency} above Shopify.`}
          />
        </section>

        <section id="report" className="scroll-mt-24">
          <SettingsHead
            title="Daily report"
            purpose="A short morning summary of what needs you. Sending it by WhatsApp or email is coming soon."
          />
          <div className="module grid gap-5 p-5 md:grid-cols-[auto_1fr_130px] md:items-end">
            <input type="hidden" name="reportChannel" value={channel} />
            <div>
              <span className="label">Send by</span>
              <div className="inline-flex items-center gap-0.5 rounded-[12px] border border-line p-1" role="radiogroup" aria-label="Send by">
                {[
                  { v: "whatsapp", label: "WhatsApp", icon: MessageCircle },
                  { v: "email", label: "Email", icon: Mail },
                ].map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    role="radio"
                    aria-checked={channel === o.v}
                    onClick={() => setChannel(o.v)}
                    className={`flex h-8 items-center gap-1.5 rounded-[9px] px-3 text-[13px] transition-colors ${channel === o.v ? "bg-ink text-canvas" : "text-ink-soft hover:text-ink"}`}
                  >
                    <o.icon size={13} /> {o.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="label" htmlFor="reportContact">
                To
              </label>
              <input
                className="input h-10"
                id="reportContact"
                name="reportContact"
                defaultValue={values.reportContact}
                placeholder={channel === "whatsapp" ? "Phone number" : "Email address"}
              />
            </div>
            <div>
              <label className="label" htmlFor="reportHour">
                At
              </label>
              <select className="input h-10" id="reportHour" name="reportHour" defaultValue={values.reportHour}>
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, "0")}:00
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>
      </fieldset>

      <div className="sticky bottom-4 z-10 mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-line-strong bg-paper/90 p-3 pl-5 backdrop-blur">
        <p className="flex-1 text-[13px] text-muted">
          {canEdit ? "Used by the next chat, plan and Autopilot check." : "Only owners and admins can change these."}
        </p>
        <Message state={state} />
        <button className="btn-primary" disabled={pending || !canEdit}>
          {pending ? "Saving…" : "Save changes"}
        </button>
      </div>
    </form>
  );
}

/** One rule on the screen: its value, with buttons to nudge it, and a meter that follows. */
function Dial({
  id,
  title,
  help,
  suffix,
  value,
  step,
  min,
  max,
  scale,
}: {
  id: string;
  title: string;
  help: string;
  suffix: string;
  value: number;
  step: number;
  min: number;
  max: number;
  /** The meter's full scale. */
  scale: number;
}) {
  const [v, setV] = useState(String(value));
  const n = Number(v);
  const nudge = (dir: 1 | -1) =>
    setV((cur) => {
      const x = Number.isFinite(Number(cur)) ? Number(cur) : value;
      const next = Math.min(max, Math.max(min, Math.round((x + dir * step) / step) * step));
      return String(Number(next.toFixed(2)));
    });
  const btn =
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line-strong text-ink-soft transition-colors hover:border-ink hover:text-ink active:translate-y-px disabled:opacity-40";
  return (
    <div className="flex flex-col p-5 pt-6">
      <label htmlFor={id} className="text-[12.5px] text-muted">
        {title}
      </label>
      <div className="mt-4 flex items-center gap-3">
        <button type="button" className={btn} onClick={() => nudge(-1)} aria-label={`Lower ${title.toLowerCase()}`}>
          <Minus size={15} />
        </button>
        <span className="flex min-w-0 flex-1 items-baseline justify-center gap-1.5">
          <input
            id={id}
            name={id}
            type="number"
            inputMode="decimal"
            value={v}
            onChange={(e) => setV(e.target.value)}
            step={step}
            min={min}
            max={max}
            className="readout min-w-[1.5ch] bg-transparent text-center text-[46px] text-ink outline-none [appearance:textfield] [field-sizing:content] [&::-webkit-inner-spin-button]:appearance-none"
          />
          <span className="text-[15px] text-muted">{suffix}</span>
        </span>
        <button type="button" className={btn} onClick={() => nudge(1)} aria-label={`Raise ${title.toLowerCase()}`}>
          <Plus size={15} />
        </button>
      </div>
      <Meter value={Number.isFinite(n) ? n : 0} max={scale} segments={20} height={6} className="mt-5" label={title} />
      <p className="mt-4 text-[12.5px] text-ink-soft">{help}</p>
    </div>
  );
}

export function AddBusinessForm() {
  const [state, action, pending] = useActionState<SettingsState, FormData>(addBusiness, undefined);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_130px_auto] sm:items-end">
      <div>
        <label className="label" htmlFor="bizName">
          New business name
        </label>
        <input className="input h-10" id="bizName" name="name" required />
      </div>
      <div>
        <label className="label" htmlFor="bizCurrency">
          Currency
        </label>
        <select className="input h-10" id="bizCurrency" name="currency" defaultValue="AED">
          {["AED", "SAR", "USD", "EUR", "GBP"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      <button className="btn-outline h-10" disabled={pending}>
        <Plus size={14} /> Add business
      </button>
      <div className="sm:col-span-3">
        <Message state={state} />
      </div>
    </form>
  );
}
