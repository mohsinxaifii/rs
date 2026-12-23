import { sql } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * Durable job queue in Postgres.
 * - enqueue is idempotent: the same idempotency key is only ever queued once.
 * - claim is one atomic statement (FOR UPDATE SKIP LOCKED), so two workers
 *   never take the same job.
 * - failures are retried with exponential backoff up to max_attempts.
 */

export type JobKind = "execute_action" | "sync_connection";
export type Job = typeof schema.jobs.$inferSelect;

export async function enqueue(
  kind: JobKind,
  payload: Record<string, unknown>,
  idempotencyKey: string,
  opts: { maxAttempts?: number; runAt?: Date } = {},
): Promise<boolean> {
  const rows = await db
    .insert(schema.jobs)
    .values({
      kind,
      payload,
      idempotencyKey,
      maxAttempts: opts.maxAttempts ?? 3,
      runAt: opts.runAt ?? new Date(),
    })
    .onConflictDoNothing({ target: schema.jobs.idempotencyKey })
    .returning({ id: schema.jobs.id });
  return rows.length > 0;
}

export async function claim(workerId: string): Promise<Job | null> {
  const res = await db.execute<Job>(sql`
    UPDATE jobs SET status = 'running', locked_at = now(), locked_by = ${workerId}, attempts = attempts + 1
    WHERE id = (
      SELECT id FROM jobs
      WHERE status = 'queued' AND run_at <= now()
      ORDER BY run_at, id
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING id, kind, payload, attempts, max_attempts AS "maxAttempts", idempotency_key AS "idempotencyKey"
  `);
  return (res.rows[0] as Job | undefined) ?? null;
}

export async function complete(id: number): Promise<void> {
  await db.execute(sql`UPDATE jobs SET status = 'done', finished_at = now(), last_error = NULL WHERE id = ${id}`);
}

/** Returns true if the job will be retried. */
export async function fail(
  job: Pick<Job, "id" | "attempts" | "maxAttempts">,
  error: string,
  retryable: boolean,
): Promise<boolean> {
  const retry = retryable && job.attempts < job.maxAttempts;
  if (retry) {
    const delaySeconds = Math.min(300, 5 * 2 ** (job.attempts - 1));
    await db.execute(sql`
      UPDATE jobs SET status = 'queued', last_error = ${error}, locked_at = NULL, locked_by = NULL,
        run_at = now() + make_interval(secs => ${delaySeconds})
      WHERE id = ${job.id}`);
  } else {
    await db.execute(sql`
      UPDATE jobs SET status = 'failed', last_error = ${error}, finished_at = now() WHERE id = ${job.id}`);
  }
  return retry;
}

/** Jobs whose worker died mid-run go back to the queue. */
export async function recoverStale(olderThanMinutes = 10): Promise<number> {
  const res = await db.execute(sql`
    UPDATE jobs SET status = 'queued', locked_at = NULL, locked_by = NULL
    WHERE status = 'running' AND locked_at < now() - make_interval(mins => ${olderThanMinutes})`);
  return res.rowCount ?? 0;
}

export async function jobStatus(idempotencyKey: string): Promise<string | null> {
  const res = await db.execute<{ status: string }>(
    sql`SELECT status FROM jobs WHERE idempotency_key = ${idempotencyKey}`,
  );
  return res.rows[0]?.status ?? null;
}
