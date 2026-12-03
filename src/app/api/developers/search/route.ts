// Owner: Agent 4.
import { getCore } from "../../../../core";
import { getIntel } from "../../../../intel";
import { makeFinderHandlers } from "../../../../intel/finder-handlers";

const h = makeFinderHandlers(() => ({ core: getCore(), keenable: getIntel().keenable }));
export const POST = h.POST;
