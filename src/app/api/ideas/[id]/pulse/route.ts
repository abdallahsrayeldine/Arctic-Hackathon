// Owner: Agent 4.
import { getCore } from "../../../../../core";
import { getIntel } from "../../../../../intel";
import { makePulseHandlers } from "../../../../../intel/pulse-handlers";

const h = makePulseHandlers(() => ({ core: getCore(), ...getIntel() }));
export const GET = h.GET;
export const POST = h.POST;
