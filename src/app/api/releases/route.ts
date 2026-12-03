import { defaultHandlers } from "../../../sandbox/handlers";
export const POST = (req: Request) => defaultHandlers().create(req);
