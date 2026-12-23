import Anthropic from "@anthropic-ai/sdk";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { AiNotConfiguredError, runChatTurn, type ChatEvent } from "@/lib/ai/agent";
import { ctxOr401 } from "@/lib/auth";
import { planDTO } from "@/lib/plan-dto";

const Body = z.object({
  conversationId: z.uuid().nullish(),
  message: z.string().trim().min(1).max(4000),
});

/**
 * Streams one chat turn as newline-delimited JSON:
 * {type:"start"} {type:"step"} {type:"text"} … then {type:"done"} or {type:"error"}.
 */
export async function POST(req: Request) {
  const ctx = await ctxOr401();
  if (ctx instanceof Response) return ctx;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Type a message first." }, { status: 400 });
  const { message } = parsed.data;

  let conversationId = parsed.data.conversationId ?? null;
  const isNew = !conversationId;
  if (conversationId) {
    const [c] = await db
      .select({ id: schema.conversations.id })
      .from(schema.conversations)
      .where(and(eq(schema.conversations.id, conversationId), eq(schema.conversations.businessId, ctx.business.id)));
    if (!c) return Response.json({ error: "Conversation not found" }, { status: 404 });
  } else {
    const [c] = await db
      .insert(schema.conversations)
      .values({ businessId: ctx.business.id, userId: ctx.user.id, title: message.slice(0, 80) })
      .returning({ id: schema.conversations.id });
    conversationId = c.id;
  }
  const convId = conversationId;

  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));
      send({ type: "start", conversationId: convId });
      try {
        const result = await runChatTurn({
          orgId: ctx.org.id,
          business: ctx.business,
          conversationId: convId,
          userMessage: message,
          onEvent: (e: ChatEvent) => send(e),
        });
        // Save the turn only once it succeeded, so a failed turn can simply be retried.
        const planId = result.planIds.at(-1) ?? null;
        await db.insert(schema.messages).values({ conversationId: convId, role: "user", text: message });
        const [saved] = await db
          .insert(schema.messages)
          .values({ conversationId: convId, role: "assistant", text: result.text, planId })
          .returning({ id: schema.messages.id });
        await db.insert(schema.usageEvents).values({
          orgId: ctx.org.id,
          kind: "ai_message",
          inputTokens: result.usage.input,
          outputTokens: result.usage.output,
        });
        send({
          type: "done",
          conversationId: convId,
          reply: {
            id: saved.id,
            role: "assistant",
            text: result.text,
            plan: planId ? await planDTO(ctx.business.id, planId, ctx.business.currency) : null,
          },
        });
      } catch (err) {
        // Don't leave an empty conversation behind when its first turn fails.
        if (isNew) await db.delete(schema.conversations).where(eq(schema.conversations.id, convId));
        let error = "The AI couldn't answer just now. Try again.";
        if (err instanceof AiNotConfiguredError) error = err.message;
        else if (err instanceof Anthropic.RateLimitError) error = "The AI is busy right now. Try again in a minute.";
        else console.error("[chat] AI turn failed", err);
        send({ type: "error", error, conversationId: isNew ? null : convId });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
