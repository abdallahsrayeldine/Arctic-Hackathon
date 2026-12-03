import { defaultHandlers } from "../../../../sandbox/handlers";
export const POST = async (req: Request, ctx: { params: Promise<{ releaseId: string }> }) => defaultHandlers().play(req, (await ctx.params).releaseId);
