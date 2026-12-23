import { and, asc, desc, eq } from "drizzle-orm";
import { ChatClient, type ChatMessage } from "@/components/chat-client";
import { db, schema } from "@/db";
import { requireCtx } from "@/lib/auth";
import { planDTO } from "@/lib/plan-dto";

const UUID = /^[0-9a-f-]{36}$/i;

export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ c?: string; q?: string; plan?: string }>;
}) {
  const ctx = await requireCtx();
  const sp = await searchParams;
  const cur = ctx.business.currency;

  let conversationId = sp.c && UUID.test(sp.c) ? sp.c : null;
  if (!conversationId && sp.plan && UUID.test(sp.plan)) {
    const [p] = await db
      .select({ conversationId: schema.plans.conversationId })
      .from(schema.plans)
      .where(and(eq(schema.plans.id, sp.plan), eq(schema.plans.businessId, ctx.business.id)));
    conversationId = p?.conversationId ?? null;
  }

  const conversations = await db
    .select({ id: schema.conversations.id, title: schema.conversations.title })
    .from(schema.conversations)
    .where(eq(schema.conversations.businessId, ctx.business.id))
    .orderBy(desc(schema.conversations.createdAt))
    .limit(30);
  if (conversationId && !conversations.some((c) => c.id === conversationId)) conversationId = null;

  let initialMessages: ChatMessage[] = [];
  if (conversationId) {
    const rows = await db
      .select()
      .from(schema.messages)
      .where(eq(schema.messages.conversationId, conversationId))
      .orderBy(asc(schema.messages.createdAt));
    initialMessages = await Promise.all(
      rows.map(async (r) => ({
        id: r.id,
        role: r.role as "user" | "assistant",
        text: r.text,
        plan: r.planId ? await planDTO(ctx.business.id, r.planId, cur) : null,
      })),
    );
  }

  return (
    <ChatClient
      key={conversationId ?? "new"}
      conversationId={conversationId}
      conversations={conversations}
      initialMessages={initialMessages}
      prefill={sp.q?.slice(0, 1000) ?? ""}
    />
  );
}
