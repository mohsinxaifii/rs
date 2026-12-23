/**
 * The worker runs approved actions and platform syncs from the job queue.
 * Run one or more alongside the web server: `npm run worker`.
 */
import os from "node:os";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { db, pool, schema } from "../db";
import { runDueAutopilot } from "../lib/autopilot";
import { executeAction } from "../lib/executor";
import { PlatformError } from "../lib/platforms/types";
import { claim, complete, enqueue, fail, recoverStale, type Job } from "../lib/queue";
import { syncConnection } from "../lib/sync";

const CONCURRENCY = Number(process.env.WORKER_CONCURRENCY ?? 8);
const SYNC_EVERY_MINUTES = Number(process.env.SYNC_EVERY_MINUTES ?? 30);
const WORKER_ID = `${os.hostname()}:${process.pid}`;

let running = 0;
let stopping = false;

async function handle(job: Job): Promise<void> {
  const payload = job.payload as Record<string, string>;
  switch (job.kind) {
    case "execute_action":
      return executeAction(payload.planActionId, job.attempts >= job.maxAttempts);
    case "sync_connection":
      return syncConnection(payload.connectionId);
    default:
      throw new PlatformError(`Unknown job kind ${job.kind}`, false);
  }
}

async function runJob(job: Job): Promise<void> {
  const started = Date.now();
  try {
    await handle(job);
    await complete(job.id);
    log(`done ${job.kind} #${job.id} in ${Date.now() - started}ms`);
  } catch (err) {
    const retryable = err instanceof PlatformError ? err.retryable : true;
    const willRetry = await fail(job, (err as Error).message, retryable);
    log(`${willRetry ? "retry" : "failed"} ${job.kind} #${job.id}: ${(err as Error).message}`);
  }
}

/** Queues a sync for live connections that haven't synced recently. */
async function scheduleSyncs(): Promise<void> {
  const cutoff = new Date(Date.now() - SYNC_EVERY_MINUTES * 60_000);
  const due = await db
    .select({ id: schema.connections.id })
    .from(schema.connections)
    .where(
      and(
        eq(schema.connections.mode, "live"),
        or(isNull(schema.connections.lastSyncedAt), lt(schema.connections.lastSyncedAt, cutoff)),
      ),
    );
  const window = Math.floor(Date.now() / (SYNC_EVERY_MINUTES * 60_000));
  for (const c of due) await enqueue("sync_connection", { connectionId: c.id }, `sync:${c.id}:auto:${window}`);
}

async function loop(): Promise<void> {
  let lastHousekeeping = 0;
  while (!stopping) {
    if (Date.now() - lastHousekeeping > 60_000) {
      lastHousekeeping = Date.now();
      try {
        const recovered = await recoverStale();
        if (recovered) log(`recovered ${recovered} stale job(s)`);
        await scheduleSyncs();
        const made = await runDueAutopilot();
        if (made) log(`autopilot made ${made} plan(s)`);
      } catch (err) {
        log(`housekeeping failed: ${(err as Error).message}`);
      }
    }

    let claimed = false;
    while (running < CONCURRENCY && !stopping) {
      let job: Job | null;
      try {
        job = await claim(WORKER_ID);
      } catch (err) {
        log(`claim failed: ${(err as Error).message}`);
        break;
      }
      if (!job) break;
      claimed = true;
      running++;
      void runJob(job).finally(() => running--);
    }
    await new Promise((r) => setTimeout(r, claimed ? 50 : 500));
  }
}

function log(msg: string) {
  console.log(`[worker] ${new Date().toISOString().slice(11, 19)} ${msg}`);
}

async function shutdown() {
  if (stopping) return;
  stopping = true;
  log("stopping, waiting for running jobs");
  const deadline = Date.now() + 20_000;
  while (running > 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100));
  await pool.end();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

log(`started (${WORKER_ID}, concurrency ${CONCURRENCY})`);
loop().catch((err) => {
  console.error("[worker] crashed:", err);
  process.exit(1);
});
