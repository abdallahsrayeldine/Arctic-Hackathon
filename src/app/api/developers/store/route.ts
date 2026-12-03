// A3: free developer onboarding. Creates the developer's CREEM store with the commission split.
import { getCreemClient } from "../../../../commerce/creem-client";
import { createStoreHandler } from "../../../../commerce/onboarding";
import { getCore } from "../../../../core";

export const dynamic = "force-dynamic";

export const POST = createStoreHandler(() => ({
  core: getCore(),
  creem: getCreemClient(),
  platformStoreId: process.env.CREEM_PLATFORM_STORE_ID || null,
  appUrl: process.env.APP_URL || "http://localhost:3000",
}));
