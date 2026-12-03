import { defaultHandlers } from "../../../../sandbox/handlers";
export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) => defaultHandlers().get(req, (await ctx.params).id);
