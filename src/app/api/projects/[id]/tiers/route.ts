// A3: opens the Backer tier for the developer's own project.
import { createTiersHandler } from "../../../../../commerce/checkout";
import { getCommerce } from "../../../../../commerce";
import { getCore } from "../../../../../core";

export const dynamic = "force-dynamic";

export const POST = createTiersHandler(() => ({ core: getCore(), commerce: getCommerce() }));
