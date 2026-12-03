// Owner: Agent 1. Sessions, communities, ideas, votes, comments. Every function takes the Db first so tests can pass their own.
import type { IdeaView } from "../../contracts/api";
import { userIdFrom } from "../../contracts/session";
import type { Role, User } from "../../contracts/types";
import type { Db } from "../db";
import { HttpError } from "../http";

export interface CommunityItem { id: string; name: string; kind: string; description: string; creatorId: string; createdAt: string }
export interface CommentItem { id: string; userId: string; userName: string; body: string; createdAt: string }

const toUser = (u: { id: string; name: string; role: string }): User => ({ id: u.id, name: u.name, role: u.role as Role });

export async function getUser(db: Db, id: string): Promise<User | null> {
  const u = await db.user.findUnique({ where: { id } });
  return u ? toUser(u) : null;
}

export async function listUsers(db: Db): Promise<User[]> {
  const users = await db.user.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }] });
  return users.map(toUser);
}

/** The signed-in persona (cookie my_uid or x-user-id header), checked against the database. 401 if missing or unknown. */
export async function requireSessionUser(db: Db, req: Request): Promise<User> {
  const id = userIdFrom(req);
  if (!id) throw new HttpError(401, "unauthenticated", "Pick a persona first.");
  const user = await getUser(db, id);
  if (!user) throw new HttpError(401, "unauthenticated", "Unknown user.");
  return user;
}

/** Like requireSessionUser, but anonymous (or unknown) visitors get null instead of an error. */
export async function optionalSessionUser(db: Db, req: Request): Promise<User | null> {
  const id = userIdFrom(req);
  return id ? getUser(db, id) : null;
}

export async function listCommunities(db: Db): Promise<CommunityItem[]> {
  const rows = await db.community.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  return rows.map(toCommunity);
}

export async function createCommunity(db: Db, userId: string, input: { name: string; description: string }): Promise<CommunityItem> {
  const row = await db.community.create({
    data: { name: input.name, description: input.description, kind: "general", creatorId: userId },
  });
  return toCommunity(row);
}

function toCommunity(c: { id: string; name: string; kind: string; description: string; creatorId: string; createdAt: Date }): CommunityItem {
  return { id: c.id, name: c.name, kind: c.kind, description: c.description, creatorId: c.creatorId, createdAt: c.createdAt.toISOString() };
}

/** Build one IdeaView: vote count, whether `userId` voted, and the project built from the idea (if any). */
export async function buildIdeaView(db: Db, ideaId: string, userId: string | null): Promise<IdeaView> {
  const idea = await db.idea.findUnique({ where: { id: ideaId } });
  if (!idea) throw new HttpError(404, "not_found", "Idea not found.");
  const [votes, mine, project] = await Promise.all([
    db.vote.count({ where: { ideaId } }),
    userId ? db.vote.findUnique({ where: { userId_ideaId: { userId, ideaId } } }) : Promise.resolve(null),
    db.project.findFirst({ where: { ideaId }, orderBy: { createdAt: "asc" }, select: { id: true } }),
  ]);
  return {
    id: idea.id, communityId: idea.communityId, title: idea.title, body: idea.body,
    votes, voteTarget: idea.voteTarget, voted: mine !== null, projectId: project?.id ?? null,
  };
}

/** Ideas of a community, most votes first, then oldest first. */
export async function listIdeas(db: Db, communityId: string, userId: string | null): Promise<IdeaView[]> {
  const ideas = await db.idea.findMany({ where: { communityId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  if (ideas.length === 0) return [];
  const ids = ideas.map((i) => i.id);
  const [counts, mine, projects] = await Promise.all([
    db.vote.groupBy({ by: ["ideaId"], where: { ideaId: { in: ids } }, _count: { _all: true } }),
    userId ? db.vote.findMany({ where: { userId, ideaId: { in: ids } } }) : Promise.resolve([]),
    db.project.findMany({ where: { ideaId: { in: ids } }, orderBy: { createdAt: "desc" }, select: { id: true, ideaId: true } }),
  ]);
  const countBy = new Map(counts.map((c) => [c.ideaId, c._count._all]));
  const votedSet = new Set(mine.map((v) => v.ideaId));
  const projectBy = new Map<string, string>();
  for (const p of projects) if (p.ideaId) projectBy.set(p.ideaId, p.id); // desc order, so the earliest project wins
  const views = ideas.map((i): IdeaView => ({
    id: i.id, communityId: i.communityId, title: i.title, body: i.body,
    votes: countBy.get(i.id) ?? 0, voteTarget: i.voteTarget, voted: votedSet.has(i.id), projectId: projectBy.get(i.id) ?? null,
  }));
  // Stable sort: ideas were fetched oldest first, so ties keep creation order.
  return views.sort((a, b) => b.votes - a.votes);
}

export async function createIdea(db: Db, userId: string, input: { communityId: string; title: string; body: string }): Promise<IdeaView> {
  const community = await db.community.findUnique({ where: { id: input.communityId } });
  if (!community) throw new HttpError(404, "not_found", "Community not found.");
  const idea = await db.idea.create({
    data: { communityId: input.communityId, authorId: userId, title: input.title, body: input.body },
  });
  return buildIdeaView(db, idea.id, userId);
}

/** Toggle: one vote per user per idea. Returns the updated view. */
export async function toggleVote(db: Db, userId: string, ideaId: string): Promise<IdeaView> {
  const idea = await db.idea.findUnique({ where: { id: ideaId }, select: { id: true } });
  if (!idea) throw new HttpError(404, "not_found", "Idea not found.");
  const where = { userId_ideaId: { userId, ideaId } };
  const existing = await db.vote.findUnique({ where });
  if (existing) {
    await db.vote.deleteMany({ where: { userId, ideaId } }); // deleteMany: a concurrent removal is not an error
  } else {
    try {
      await db.vote.create({ data: { userId, ideaId } });
    } catch (e) {
      // A concurrent request created the same vote first: treat as already voted.
      if ((e as { code?: string }).code !== "P2002") throw e;
    }
  }
  return buildIdeaView(db, ideaId, userId);
}

export async function listComments(db: Db, ideaId: string): Promise<CommentItem[]> {
  const idea = await db.idea.findUnique({ where: { id: ideaId }, select: { id: true } });
  if (!idea) throw new HttpError(404, "not_found", "Idea not found.");
  const rows = await db.comment.findMany({ where: { ideaId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  const users = await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.userId))] } } });
  const nameBy = new Map(users.map((u) => [u.id, u.name]));
  return rows.map((r) => toComment(r, nameBy.get(r.userId) ?? "Unknown"));
}

export async function createComment(db: Db, user: User, ideaId: string, input: { body: string }): Promise<CommentItem> {
  const idea = await db.idea.findUnique({ where: { id: ideaId }, select: { id: true } });
  if (!idea) throw new HttpError(404, "not_found", "Idea not found.");
  const row = await db.comment.create({ data: { userId: user.id, ideaId, body: input.body } });
  return toComment(row, user.name);
}

function toComment(c: { id: string; userId: string; body: string; createdAt: Date }, userName: string): CommentItem {
  return { id: c.id, userId: c.userId, userName, body: c.body, createdAt: c.createdAt.toISOString() };
}
