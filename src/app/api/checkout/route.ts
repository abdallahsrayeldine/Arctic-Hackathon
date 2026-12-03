// A3: supporter checkout in the developer's own CREEM store.
import { createCheckoutHandler } from "../../../commerce/checkout";
import { getCreemClient } from "../../../commerce/creem-client";
import { getCore } from "../../../core";

export const dynamic = "force-dynamic";

export const POST = createCheckoutHandler(() => ({ core: getCore(), creem: getCreemClient(), appUrl: process.env.APP_URL || "http://localhost:3000" }));
