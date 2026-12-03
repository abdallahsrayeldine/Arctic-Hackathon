// Owner: Agent 4.
import { getCore } from "../../../core";
import { getIntel } from "../../../intel";
import { makeRadarHandlers } from "../../../intel/radar-handlers";

const h = makeRadarHandlers(() => ({ core: getCore(), keenable: getIntel().keenable }));
export const POST = h.POST;
