// A3: Pro upgrade checkout in the Mergeyard (platform) CREEM store.
import { createProCheckoutHandler } from "../../../../../commerce/checkout";
import { getCreemClient } from "../../../../../commerce/creem-client";
import { getCore } from "../../../../../core";

export const dynamic = "force-dynamic";

export const POST = createProCheckoutHandler(() => ({ core: getCore(), creem: getCreemClient(), appUrl: process.env.APP_URL || "http://localhost:3000" }));
