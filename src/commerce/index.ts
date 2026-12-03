// Owner: Agent 3. The real CommerceService, memoised.
import type { CommerceService } from "../contracts/commerce";
import { getCore } from "../core";
import { getCreemClient } from "./creem-client";
import { createCommerceService } from "./service";

const g = globalThis as unknown as { __commerce?: CommerceService };
export const getCommerce = (): CommerceService => (g.__commerce ??= createCommerceService({ core: getCore(), creem: getCreemClient() }));
