import { defaultHandlers } from "../../../../../sandbox/handlers";
export const POST = async (req: Request, ctx: { params: Promise<{ id: string }> }) => defaultHandlers().test(req, (await ctx.params).id);
