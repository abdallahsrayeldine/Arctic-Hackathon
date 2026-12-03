// Owner: Agent 1. Swap the fake for the Prisma implementation here.
import type { CoreService } from "../contracts/core";
import { createFakeCore } from "./fake";
const g = globalThis as unknown as { __core?: CoreService };
export const getCore = (): CoreService => (g.__core ??= createFakeCore());
