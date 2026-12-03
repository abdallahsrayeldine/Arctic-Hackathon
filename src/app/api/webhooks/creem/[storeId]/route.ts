// A3: CREEM events for a developer's own store (Backer, Beta Pass, Premium sales and refunds).
import { getCore } from "../../../../../core";
import { getCommerce } from "../../../../../commerce";
import { createDeveloperWebhookHandler } from "../../../../../commerce/webhooks";

export const dynamic = "force-dynamic";

export const POST = createDeveloperWebhookHandler(() => ({ core: getCore(), commerce: getCommerce() }));
