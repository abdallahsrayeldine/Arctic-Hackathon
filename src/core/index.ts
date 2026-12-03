// Owner: Agent 1. Picks the CoreService implementation.
import type { CoreService } from "../contracts/core";
import { createFakeCore } from "./fake";
import { createPrismaCore } from "./prisma-core";
const g = globalThis as unknown as { __core?: CoreService };
// Tests (VITEST set) always get the fake so other agents' suites never need a database.
const make = (): CoreService => (!process.env.VITEST && process.env.DATABASE_URL ? createPrismaCore() : createFakeCore());
export const getCore = (): CoreService => (g.__core ??= make());
