// A3: CREEM events for our own store (Pro subscriptions).
import { getCore } from "../../../../../core";
import { getCommerce } from "../../../../../commerce";
import { createPlatformWebhookHandler } from "../../../../../commerce/webhooks";

export const dynamic = "force-dynamic";

export const POST = createPlatformWebhookHandler(() => ({ core: getCore(), commerce: getCommerce() }));
