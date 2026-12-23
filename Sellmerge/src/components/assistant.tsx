"use client";

import { Maximize2, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ChatThread } from "./chat-thread";
import { Orb } from "./orb";

type Open = { prompt?: string; send?: boolean };
type Ctx = { open: (o?: Open) => void; close: () => void };

const AssistantContext = createContext<Ctx>({ open: () => {}, close: () => {} });
export const useAssistant = () => useContext(AssistantContext);

/** The AI, one click away on every page, in a panel that slides in from the right. */
export function AssistantProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<{ open: boolean; key: number; prompt?: string; send?: boolean }>({
    open: false,
    key: 0,
  });
  const [conversationId, setConversationId] = useState<string | null>(null);

  const open = useCallback((o: Open = {}) => {
    setState((s) =>
      o.prompt
        ? { open: true, key: s.key + 1, prompt: o.prompt, send: o.send }
        : { ...s, open: true, prompt: undefined, send: false },
    );
    if (o.prompt) setConversationId(null);
  }, []);
  const close = useCallback(() => setState((s) => ({ ...s, open: false })), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setState((s) => ({ ...s, open: !s.open }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const value = useMemo(() => ({ open, close }), [open, close]);

  return (
    <AssistantContext.Provider value={value}>
      {children}
      {state.open && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={close} aria-hidden />
      )}
      <aside
        className={`fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-line bg-canvas shadow-2xl transition-transform duration-300 ease-out ${state.open ? "translate-x-0" : "pointer-events-none translate-x-full"}`}
        aria-label="Sellmerge AI"
        aria-hidden={!state.open}
      >
        <div className="flex h-16 items-center justify-between border-b border-line bg-paper px-4">
          <p className="flex items-center gap-3">
            <Orb size={30} />
            <span>
              <span className="block text-[14px] font-semibold leading-tight">Ask Sellmerge</span>
              <span className="block text-[12px] leading-tight text-muted">Changes wait for your approval</span>
            </span>
          </p>
          <div className="flex items-center gap-1">
            <button
              className="btn-ghost h-8 w-8 p-0"
              title="New chat"
              aria-label="New chat"
              onClick={() => {
                setConversationId(null);
                setState((s) => ({ ...s, key: s.key + 1, prompt: undefined, send: false }));
              }}
            >
              <Plus size={16} />
            </button>
            <Link
              href={conversationId ? `/chat?c=${conversationId}` : "/chat"}
              className="btn-ghost h-8 w-8 p-0"
              title="Open full chat"
              aria-label="Open full chat"
              onClick={close}
            >
              <Maximize2 size={15} />
            </Link>
            <button className="btn-ghost h-8 w-8 p-0" onClick={close} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        </div>
        {state.open || state.key > 0 ? (
          <div className="min-h-0 flex-1">
            <ChatThread
              key={state.key}
              compact
              conversationId={conversationId}
              initialMessages={[]}
              prefill={state.prompt}
              autoSend={state.send}
              onConversation={(id) => {
                setConversationId(id);
                router.refresh();
              }}
            />
          </div>
        ) : null}
      </aside>
    </AssistantContext.Provider>
  );
}

/** A button that opens the AI with a question already asked. */
export function AskButton({
  prompt,
  children,
  className = "btn-outline px-3 py-1.5 text-xs",
  send = true,
}: {
  prompt?: string;
  children: React.ReactNode;
  className?: string;
  send?: boolean;
}) {
  const { open } = useAssistant();
  return (
    <button type="button" className={className} onClick={() => open({ prompt, send })}>
      {children}
    </button>
  );
}
