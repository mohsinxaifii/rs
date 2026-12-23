import Anthropic from "@anthropic-ai/sdk";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { buildTools, type ToolScope } from "./tools";

export const MODEL = process.env.SELLMERGE_MODEL ?? "claude-opus-5-5";

const SYSTEM = `You are Sellmerge, the assistant that runs an online seller's business across their stores, marketplaces and ad accounts from one chat.

How you work:
- Get facts from your tools before answering. Never guess numbers, ids or what is connected.
- Money is in the business's currency (given in tool results). Profit means real profit after product cost, platform fees, ads and delivery.
- When the seller asks for a change, or a change is clearly the right fix, call propose_plan with exact absolute values for every affected listing or ad. Include every platform the request covers ("everywhere" means every active listing of that product). Only use action types listed in a listing's or ad's can_change; if a needed change isn't supported on a platform, say so.
- Nothing you propose runs until the seller approves it. Don't say a change is done. Say it's ready for approval.
- The seller's rules are enforced by the server. If an action comes back blocked, explain why in one line and offer an alternative that fits the rules, but don't propose a plan that breaks them on purpose.
- If a request is ambiguous in a way that changes what you would do (which product, how much), ask one short question instead of guessing.

How you write:
- Short and plain, like a sharp operations manager talking to a busy owner. Lead with the answer. Most replies fit in two to four sentences.
- Use the numbers. A short list is fine for several items; no headings, no tables.
- After proposing a plan, summarize it in one or two sentences. The seller sees the full plan as a card below your message.`;

export type ChatResult = {
  text: string;
  planIds: string[];
  usage: { input: number; output: number };
};

export class AiNotConfiguredError extends Error {}

/** Live progress for the browser while a turn runs. */
export type ChatEvent = { type: "step"; tool: string } | { type: "text"; delta: string };

/**
 * One chat turn. Previous turns are replayed as plain text (their tool calls
 * are not kept), and the current turn runs through the SDK's tool runner.
 */
export async function runChatTurn(opts: {
  orgId: string;
  business: { id: string; name: string; currency: string };
  conversationId: string;
  userMessage: string;
  onEvent?: (e: ChatEvent) => void;
}): Promise<ChatResult> {
  const history = await db
    .select({
      role: schema.messages.role,
      text: schema.messages.text,
      planId: schema.messages.planId,
      planStatus: schema.plans.status,
    })
    .from(schema.messages)
    .leftJoin(schema.plans, eq(schema.plans.id, schema.messages.planId))
    .where(eq(schema.messages.conversationId, opts.conversationId))
    .orderBy(asc(schema.messages.createdAt));

  const messages: Anthropic.Beta.BetaMessageParam[] = history.slice(-30).map((h) => ({
    role: h.role as "user" | "assistant",
    content: h.planId ? `${h.text}\n\n[Plan ${h.planId} — status: ${h.planStatus}]` : h.text,
  }));
  messages.push({ role: "user", content: opts.userMessage });
  // The API needs the conversation to start with a user turn.
  while (messages.length && messages[0].role !== "user") messages.shift();

  const [rules] = await db
    .select()
    .from(schema.businessRules)
    .where(eq(schema.businessRules.businessId, opts.business.id));
  const businessBlock = [
    `Business: ${opts.business.name}. Currency: ${opts.business.currency}.`,
    rules &&
      `Seller's rules: never go below ${rules.minMarginBps / 100}% margin; change a price by at most ${rules.maxPriceChangeBps / 100}% at once; stock that lasts under ${rules.lowStockDays} days is low.`,
    rules?.notes && `The seller also asked you to always remember:\n${rules.notes}`,
  ]
    .filter(Boolean)
    .join("\n");

  const scope: ToolScope = {
    orgId: opts.orgId,
    businessId: opts.business.id,
    currency: opts.business.currency,
    conversationId: opts.conversationId,
    proposedPlanIds: [],
  };

  let final: Anthropic.Beta.BetaMessage | null = null;
  const usage = { input: 0, output: 0 };
  try {
    const client = new Anthropic();
    const runner = client.beta.messages.toolRunner({
      model: MODEL,
      max_tokens: 16000,
      max_iterations: 12,
      stream: true,
      output_config: { effort: "medium" },
      // If Claude Opus declines for policy reasons, the API retries on a fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      cache_control: { type: "ephemeral" },
      system: [
        { type: "text", text: SYSTEM },
        { type: "text", text: businessBlock },
      ],
      tools: buildTools(scope),
      messages,
    });

    for await (const stream of runner) {
      stream.on("text", (delta) => opts.onEvent?.({ type: "text", delta }));
      stream.on("contentBlock", (block) => {
        if (block.type === "tool_use") opts.onEvent?.({ type: "step", tool: block.name });
      });
      const message = await stream.finalMessage();
      final = message;
      usage.input +=
        message.usage.input_tokens +
        (message.usage.cache_read_input_tokens ?? 0) +
        (message.usage.cache_creation_input_tokens ?? 0);
      usage.output += message.usage.output_tokens;
    }
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      throw new AiNotConfiguredError("The AI isn't set up: the Anthropic credentials were rejected.");
    }
    if (err instanceof Anthropic.APIError) throw err;
    if (err instanceof Error && /credentials|api key|apiKey|authToken/i.test(err.message)) {
      throw new AiNotConfiguredError(
        "The AI isn't set up yet. Set ANTHROPIC_API_KEY (or run `ant auth login`) and restart.",
      );
    }
    throw err;
  }

  let text = "";
  if (final?.stop_reason === "refusal") {
    text = "I can't help with that request.";
  } else if (final) {
    text = final.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n\n")
      .trim();
    if (final.stop_reason === "max_tokens") text += "\n\n(Reply cut short.)";
  }
  if (!text) text = scope.proposedPlanIds.length ? "Here's the plan. Review it and approve when ready." : "Done.";

  return { text, planIds: scope.proposedPlanIds, usage };
}
