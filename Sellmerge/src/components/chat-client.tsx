"use client";

import { MessageSquare, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChatThread, type ChatMessage } from "./chat-thread";

export type { ChatMessage };

export function ChatClient(props: {
  conversationId: string | null;
  conversations: { id: string; title: string }[];
  initialMessages: ChatMessage[];
  prefill: string;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(props.conversationId);
  return (
    <div className="grid h-full gap-0 lg:grid-cols-[260px_1fr]">
      <aside className="hidden flex-col border-r border-line lg:flex">
        <div className="px-4 pb-4 pt-6">
          <h1 className="font-display text-[22px] leading-none">Ask AI</h1>
          <p className="mt-1.5 text-[13px] text-muted">Tell it what to do. You approve every change.</p>
          <Link href="/chat" className="btn-outline mt-4 h-9 w-full text-[13px]">
            <Plus size={14} /> New chat
          </Link>
        </div>
        <ul className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
          {props.conversations.length === 0 && <li className="px-2.5 py-2 text-sm text-muted">No chats yet.</li>}
          {props.conversations.map((c) => (
            <li key={c.id}>
              <Link
                href={`/chat?c=${c.id}`}
                className={`flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] ${c.id === current ? "bg-paper text-ink ring-1 ring-line" : "text-ink-soft hover:bg-paper/60"}`}
              >
                <MessageSquare size={14} className="shrink-0 text-muted" />
                <span className="truncate">{c.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      </aside>
      <div className="mx-auto flex h-full min-h-0 w-full max-w-3xl flex-col">
        <ChatThread
          conversationId={props.conversationId}
          initialMessages={props.initialMessages}
          prefill={props.prefill}
          onConversation={(id) => {
            setCurrent(id);
            window.history.replaceState(null, "", id ? `/chat?c=${id}` : "/chat");
            router.refresh();
          }}
        />
      </div>
    </div>
  );
}
