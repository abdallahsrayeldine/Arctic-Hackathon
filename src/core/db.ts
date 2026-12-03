// The single PrismaClient. Services take a Db parameter so tests can pass their own.
import { PrismaClient } from "@prisma/client";

export type Db = PrismaClient;
const g = globalThis as unknown as { __prisma?: PrismaClient };
export const getPrisma = (): Db => (g.__prisma ??= new PrismaClient());
