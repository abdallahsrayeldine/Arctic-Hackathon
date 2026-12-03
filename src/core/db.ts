// The single PrismaClient. Services take a Db parameter so tests can pass their own.
import { PrismaClient, type Prisma } from "@prisma/client";

export type Db = PrismaClient;
const g = globalThis as unknown as { __prisma?: PrismaClient };
export const getPrisma = (): Db => (g.__prisma ??= new PrismaClient());

/**
 * SQLite has one writer. Parallel interactive transactions queue inside Prisma and can hit its maxWait/timeout on a slow
 * machine (H-A1-002), so within this process write transactions run one at a time through a per-client queue.
 */
const TX_OPTIONS = { maxWait: 15_000, timeout: 15_000 } as const;
const queues = new WeakMap<object, Promise<unknown>>();
export function serialTx<T>(db: Db, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  const run = () => db.$transaction(fn, TX_OPTIONS);
  const prev = queues.get(db) ?? Promise.resolve();
  const next = prev.then(run, run);
  queues.set(db, next.catch(() => undefined));
  return next;
}
