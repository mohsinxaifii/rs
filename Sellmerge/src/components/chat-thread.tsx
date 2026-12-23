"use client";

import { ArrowUp, Check, ClipboardList, Loader2, LockKeyhole, Megaphone, Package, Wallet } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PlanDTO } from "@/lib/plan-dto";
import { useTypewriter } from "./home-command";
import { Orb } from "./orb";
import { PlanCard } from "./plan-card";
import { PlatformIcon } from "./platform-icon";
import { RichText } from "./rich-text";

export type ChatMessage = { id: string; role: "user" | "assistant"; text: string; plan: PlanDTO | null };

const STEP_LABEL: Record<string, string> = {
  get_business_overview: "Reading your business",
  list_products: "Checking products on every platform",
  get_product: "Opening the product",
  list_ads: "Checking ad performance",
  propose_plan: "Drafting a plan and checking your rules",
};

export const SUGGESTIONS = [
  "What needs my attention today?",
  "What was my real profit this month?",
  "Which ads are losing money?",
  "Raise the black mug 5% everywhere and pause its ads.",
];
const PLATFORMS = ["shopify", "amazon", "noon", "woocommerce", "meta_ads", "google_ads"];
const SUGGESTION_ICONS = [ClipboardList, Wallet, Megaphone, Package];

type Live = { steps: string[]; text: string } | null;

export function ChatThread(props: {
  conversationId: string | null;
  initialMessages: ChatMessage[];
  prefill?: string;
  /** Sends `prefill` as soon as the thread opens. */
  autoSend?: boolean;
  compact?: boolean;
  onConversation?: (id: string | null) => void;
}) {
  const [conversationId, setConversationId] = useState(props.conversationId);
  const [messages, setMessages] = useState(props.initialMessages);
  const [input, setInput] = useState(props.autoSend ? "" : (props.prefill ?? ""));
  const [live, setLive] = useState<Live>(null);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const typed = useTypewriter(!input && !focused && !props.compact);
  const scroller = useRef<HTMLDivElement>(null);
  const localSeq = useRef(0);
  const autoSent = useRef(false);
  const sending = live !== null;

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, live]);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || live) return;
      setError(null);
      const optimistic: ChatMessage = { id: `local-${++localSeq.current}`, role: "user", text: message, plan: null };
      setMessages((m) => [...m, optimistic]);
      setInput("");
      setLive({ steps: [], text: "" });
      const fail = (msg: string) => {
        // The turn wasn't saved; put the text back so it can be sent again.
        setMessages((m) => m.filter((x) => x.id !== optimistic.id));
        setInput(message);
        setError(msg);
      };
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversationId, message }),
        });
        if (!res.ok || !res.body) {
          const body = await res.json().catch(() => ({}));
          return fail(body.error ?? "Something went wrong. Try again.");
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line) continue;
            const ev = JSON.parse(line);
            if (ev.type === "step") {
              // Text written before a tool call is the model thinking aloud; the step replaces it.
              setLive((l) => (l ? { steps: [...l.steps, STEP_LABEL[ev.tool] ?? "Working"], text: "" } : l));
            } else if (ev.type === "text") {
              setLive((l) => (l ? { ...l, text: l.text + ev.delta } : l));
            } else if (ev.type === "done") {
              setMessages((m) => [...m, ev.reply]);
              if (ev.conversationId !== conversationId) {
                setConversationId(ev.conversationId);
                props.onConversation?.(ev.conversationId);
              }
            } else if (ev.type === "error") {
              if (ev.conversationId === null && conversationId === null) props.onConversation?.(null);
              fail(ev.error);
            }
          }
        }
      } catch {
        fail("Couldn't reach Sellmerge. Check your connection and try again.");
      } finally {
        setLive(null);
      }
    },
    [conversationId, live, props],
  );

  useEffect(() => {
    if (props.autoSend && props.prefill && !autoSent.current) {
      autoSent.current = true;
      void send(props.prefill);
    }
  }, [props.autoSend, props.prefill, send]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scroller} className={`flex-1 space-y-6 overflow-y-auto ${props.compact ? "px-4 py-5" : "px-6 py-8"}`}>
        {messages.length === 0 && !sending && (
          <div className={`mx-auto flex max-w-2xl flex-col items-center text-center ${props.compact ? "pt-2" : "pt-10"}`}>
            <Orb size={props.compact ? 52 : 68} />
            <h2 className={`font-display mt-6 ${props.compact ? "text-[24px]" : "text-[34px]"}`}>What should we work on?</h2>
            <div className="mt-4 flex items-center gap-2.5 text-[13.5px] text-muted">
              <span className="flex gap-1">
                {PLATFORMS.map((p) => (
                  <PlatformIcon key={p} platform={p} size={20} />
                ))}
              </span>
              Sees stock, prices, fees and ads on each
            </div>
            <div className={`mt-8 grid w-full gap-2.5 text-left ${props.compact ? "" : "sm:grid-cols-2"}`}>
              {SUGGESTIONS.map((s, i) => {
                const Icon = SUGGESTION_ICONS[i];
                return (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="group flex items-center gap-3.5 rounded-2xl border border-line bg-paper p-3.5 text-left transition-colors hover:border-ink-soft"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-panel text-ink-soft transition-colors group-hover:bg-ink group-hover:text-canvas">
                      <Icon size={17} strokeWidth={1.75} />
                    </span>
                    <span className="text-[14px] leading-snug text-ink-soft group-hover:text-ink">{s}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[80%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-[15px] text-canvas">{m.text}</div>
            </div>
          ) : (
            <div key={m.id} className="animate-rise flex gap-3">
              <span className="mt-0.5 shrink-0">
                <Orb size={28} />
              </span>
              <div className="min-w-0 flex-1">
                <RichText text={m.text} />
                {m.plan && <PlanCard initial={m.plan} />}
              </div>
            </div>
          ),
        )}

        {live && (
          <div className="flex gap-3" aria-live="polite">
            <Orb size={28} thinking />
            <div className="min-w-0 flex-1">
              <ol className="relative space-y-2.5 border-l border-line pl-4">
                {(live.steps.length ? live.steps : ["Looking across your platforms"]).map((s, i, arr) => {
                  const current = i === arr.length - 1 && !live.text;
                  return (
                    <li key={i} className="animate-rise relative flex items-center gap-2 text-[13px] text-muted">
                      <span
                        className={`absolute -left-[21px] flex h-2.5 w-2.5 items-center justify-center rounded-full ${current ? "bg-ink" : "bg-line-strong"}`}
                      >
                        {current && <span className="absolute h-2.5 w-2.5 animate-ping rounded-full bg-ink/60" />}
                      </span>
                      {current ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                      <span className={current ? "text-ink" : ""}>{s}</span>
                    </li>
                  );
                })}
              </ol>
              {live.text && (
                <div className="mt-3">
                  <RichText text={live.text} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <form
        className={props.compact ? "border-t border-line bg-paper p-3" : "mx-auto w-full max-w-3xl px-4 pb-5 pt-2"}
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        {error && (
          <p className="mb-2 rounded-lg bg-bad-soft px-3 py-2 text-sm text-bad" role="alert">
            {error}
          </p>
        )}
        <div className="relative flex items-end gap-2 rounded-[20px] border border-line-strong bg-paper p-2 focus-within:border-ink-soft">
          {!input && !props.compact && (
            <p className="pointer-events-none absolute left-4 top-3.5 text-[15px] text-muted" aria-hidden>
              {focused ? "Ask, or tell Sellmerge what to change" : typed}
              <span className="caret" />
            </p>
          )}
          <textarea
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className="relative max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-1.5 text-[15px] text-ink outline-none placeholder:text-muted"
            rows={1}
            value={input}
            placeholder={props.compact ? "Ask, or tell Sellmerge what to change" : undefined}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            aria-label="Message"
          />
          <button
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ink text-canvas transition-[opacity,transform] active:translate-y-px disabled:opacity-25"
            disabled={sending || !input.trim()}
            aria-label="Send"
          >
            {sending ? <Loader2 size={15} className="animate-spin" /> : <ArrowUp size={16} />}
          </button>
        </div>
        <p className="mt-2 flex items-center gap-1.5 px-1 text-[12px] text-muted">
          <LockKeyhole size={12} /> Nothing changes on your platforms until you approve
        </p>
      </form>
    </div>
  );
}
