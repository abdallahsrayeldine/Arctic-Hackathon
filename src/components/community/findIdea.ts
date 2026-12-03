import { api, type WebResult } from "../../web/api";
import type { IdeaView } from "../../contracts/api";

/** There is no single-idea route: look in the hinted community first, then scan all communities. */
export async function findIdea(ideaId: string, communityId?: string | null): Promise<WebResult<IdeaView>> {
  const notFound: WebResult<IdeaView> = { ok: false, error: { code: "not_found", message: "Idea not found." } };
  if (communityId) {
    const r = await api.ideas(communityId);
    if (!r.ok) return r;
    const hit = r.data.find((i) => i.id === ideaId);
    if (hit) return { ok: true, data: hit, fixture: r.fixture };
  }
  const cs = await api.communities();
  if (!cs.ok) return cs;
  for (const c of cs.data) {
    if (c.id === communityId) continue;
    const r = await api.ideas(c.id);
    if (!r.ok) continue;
    const hit = r.data.find((i) => i.id === ideaId);
    if (hit) return { ok: true, data: hit, fixture: r.fixture };
  }
  return notFound;
}
