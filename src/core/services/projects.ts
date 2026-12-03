// Projects, funding goal, rewards, devlogs, follows and feed (Agent 1). Pure functions: db first, core for access checks.
import type { z } from "zod";
import type { Body, ProjectView } from "../../contracts/api";
import type { CoreService } from "../../contracts/core";
import { LIMITS } from "../../contracts/rules";
import { userIdFrom } from "../../contracts/session";
import type { Developer, Need, Plan, TierKind } from "../../contracts/types";
import type { Db } from "../db";
import { HttpError } from "../http";

type ProjectInput = z.infer<typeof Body.project>;
type DevlogInput = z.infer<typeof Body.devlog>;
type RewardInput = z.infer<typeof Body.reward>;
type GoalInput = z.infer<typeof Body.goal>;

export interface DevlogView { id: string; projectId: string; title: string; body: string; visibility: "public" | "backers"; createdAt: string }
export type RewardView = ProjectView["rewards"][number];
export interface FeedItemView { id: string; projectId: string; projectName: string; type: string; title: string; url: string | null; createdAt: string }

const NEEDS: Need[] = ["backer", "stable", "beta", "sandbox"];
const BACKERS_TYPE = "devlog_backers";

/** Pro only while the paid period has not ended; a lapsed Pro gets Free limits. */
export function effectivePlan(dev: Pick<Developer, "plan" | "planPeriodEnd">, now = new Date()): Plan {
  if (dev.plan !== "pro") return "free";
  return dev.planPeriodEnd === null || dev.planPeriodEnd.getTime() > now.getTime() ? "pro" : "free";
}

/** The signed-in user id if the request carries a known persona, else null (never throws). */
export async function optionalUserId(req: Request, core: CoreService): Promise<string | null> {
  const id = userIdFrom(req);
  if (!id) return null;
  return (await core.getUser(id)) ? id : null;
}

async function loadProject(db: Db, id: string) {
  const project = await db.project.findUnique({ where: { id } });
  if (!project) throw new HttpError(404, "not_found", "Project not found.");
  return project;
}

async function isOwner(core: CoreService, userId: string | null, developerId: string): Promise<boolean> {
  if (!userId) return false;
  const dev = await core.getDeveloperByUser(userId);
  return dev?.id === developerId;
}

/** Throws 404 for a missing project and 403 unless the user is the owning developer. */
export async function requireOwner(db: Db, core: CoreService, userId: string, projectId: string) {
  const project = await loadProject(db, projectId);
  if (!(await isOwner(core, userId, project.developerId))) {
    throw new HttpError(403, "forbidden", "Only the project's developer can do this.");
  }
  return project;
}

/** True for the owner and for anyone holding an active backer-or-better entitlement. */
async function canReadBackers(core: CoreService, userId: string | null, project: { id: string; developerId: string }): Promise<boolean> {
  if (!userId) return false;
  if (await isOwner(core, userId, project.developerId)) return true;
  return core.hasAccess(userId, project.id, "backer");
}

async function goalView(db: Db, project: { id: string; goalAmount: number | null; goalTitle: string | null }): Promise<ProjectView["goal"]> {
  if (project.goalAmount === null) return null;
  const sum = await db.sale.aggregate({ where: { projectId: project.id, splitStatus: { not: "reversed" } }, _sum: { amountCents: true } });
  return { title: project.goalTitle ?? "", amountCents: project.goalAmount, raisedCents: sum._sum.amountCents ?? 0 };
}

type ProjectRow = NonNullable<Awaited<ReturnType<Db["project"]["findUnique"]>>>;

async function toView(db: Db, core: CoreService, p: ProjectRow, userId: string | null): Promise<ProjectView> {
  const [goal, tiers, rewards, following] = await Promise.all([
    goalView(db, p),
    db.tier.findMany({ where: { projectId: p.id }, orderBy: { priceCents: "asc" } }),
    db.reward.findMany({ where: { projectId: p.id }, orderBy: { minAmount: "asc" } }),
    userId ? db.follow.findUnique({ where: { userId_projectId: { userId, projectId: p.id } } }) : Promise.resolve(null),
  ]);
  const access = { backer: false, stable: false, beta: false, sandbox: false };
  if (userId) {
    for (const need of NEEDS) access[need] = await core.hasAccess(userId, p.id, need); // owners get no shortcut: matches what play/release routes enforce
  }
  return {
    id: p.id, name: p.name, summary: p.summary, communityId: p.communityId, developerId: p.developerId,
    goal,
    tiers: tiers.map((t) => ({ kind: t.kind as TierKind, priceCents: t.priceCents })),
    rewards: rewards.map(toRewardView),
    access, following: following !== null, demoReleaseId: p.demoReleaseId,
  };
}

const toRewardView = (r: { id: string; minAmount: number; description: string; quantity: number | null }): RewardView =>
  ({ id: r.id, minAmountCents: r.minAmount, description: r.description, remaining: r.quantity });

export async function getProjectView(db: Db, core: CoreService, id: string, userId: string | null): Promise<ProjectView> {
  return toView(db, core, await loadProject(db, id), userId);
}

export async function listProjects(db: Db, core: CoreService, opts: { communityId?: string; developerId?: string; userId: string | null }): Promise<ProjectView[]> {
  const where: { communityId?: string; developerId?: string } = {};
  if (opts.communityId) where.communityId = opts.communityId;
  if (opts.developerId) where.developerId = opts.developerId;
  const rows = await db.project.findMany({ where, orderBy: { createdAt: "asc" } });
  return Promise.all(rows.map((p) => toView(db, core, p, opts.userId)));
}

export async function createProject(db: Db, core: CoreService, requester: { userId: string; developer: Developer }, input: ProjectInput): Promise<ProjectView> {
  const { developer } = requester;
  const plan = effectivePlan(developer);
  const limit = LIMITS[plan].projects;
  const existing = await db.project.count({ where: { developerId: developer.id } });
  if (existing >= limit) {
    throw new HttpError(403, "plan_limit", `The ${plan === "free" ? "Free" : "Pro"} plan allows ${limit} project${limit === 1 ? "" : "s"}.${plan === "free" ? " Upgrade to Pro to add more." : ""}`);
  }
  if (!(await db.community.findUnique({ where: { id: input.communityId } }))) throw new HttpError(404, "not_found", "Community not found.");
  if (input.ideaId) {
    const idea = await db.idea.findUnique({ where: { id: input.ideaId } });
    if (!idea) throw new HttpError(404, "not_found", "Idea not found.");
    if (idea.communityId !== input.communityId) throw new HttpError(400, "wrong_community", "That idea belongs to a different community.");
  }
  const row = await db.project.create({
    data: { developerId: developer.id, communityId: input.communityId, ideaId: input.ideaId, name: input.name, summary: input.summary, repoUrl: input.repoUrl, rightsConfirmed: false },
  });
  // Race guard: parallel creates can all pass the count above. Keep only the first `limit` projects (oldest, then id) and undo ours if it is not one of them.
  const kept = await db.project.findMany({ where: { developerId: developer.id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: limit, select: { id: true } });
  if (!kept.some((k) => k.id === row.id)) {
    await db.project.deleteMany({ where: { id: row.id } });
    throw new HttpError(403, "plan_limit", `The ${plan === "free" ? "Free" : "Pro"} plan allows ${limit} project${limit === 1 ? "" : "s"}.`);
  }
  return toView(db, core, row, requester.userId);
}

/** Toggle: follows if not following, unfollows otherwise. */
export async function toggleFollow(db: Db, userId: string, projectId: string): Promise<{ following: boolean }> {
  await loadProject(db, projectId);
  const key = { userId_projectId: { userId, projectId } };
  if (await db.follow.findUnique({ where: key })) {
    await db.follow.delete({ where: key });
    return { following: false };
  }
  await db.follow.create({ data: { userId, projectId } });
  return { following: true };
}

const toDevlogView = (d: { id: string; projectId: string; title: string; body: string; visibility: string; createdAt: Date }): DevlogView =>
  ({ id: d.id, projectId: d.projectId, title: d.title, body: d.body, visibility: d.visibility === "backers" ? "backers" : "public", createdAt: d.createdAt.toISOString() });

/** Newest first. Backers-only entries are omitted entirely unless the viewer is the owner or holds backer access. */
export async function listDevlogs(db: Db, core: CoreService, projectId: string, userId: string | null): Promise<DevlogView[]> {
  const project = await loadProject(db, projectId);
  const seeBackers = await canReadBackers(core, userId, project);
  const rows = await db.devlog.findMany({
    where: { projectId, ...(seeBackers ? {} : { visibility: "public" }) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return rows.map(toDevlogView);
}

export async function createDevlog(db: Db, core: CoreService, userId: string, projectId: string, input: DevlogInput): Promise<DevlogView> {
  await requireOwner(db, core, userId, projectId);
  const row = await db.devlog.create({ data: { projectId, title: input.title, body: input.body, visibility: input.visibility } });
  await db.feedItem.create({ data: { projectId, type: input.visibility === "backers" ? BACKERS_TYPE : "devlog", title: input.title, url: null } });
  return toDevlogView(row);
}

export async function listRewards(db: Db, projectId: string): Promise<RewardView[]> {
  await loadProject(db, projectId);
  return (await db.reward.findMany({ where: { projectId }, orderBy: { minAmount: "asc" } })).map(toRewardView);
}

export async function createReward(db: Db, core: CoreService, userId: string, projectId: string, input: RewardInput): Promise<RewardView> {
  await requireOwner(db, core, userId, projectId);
  const row = await db.reward.create({ data: { projectId, minAmount: input.minAmount, description: input.description, quantity: input.quantity } });
  return toRewardView(row);
}

export async function getGoal(db: Db, projectId: string): Promise<ProjectView["goal"]> {
  return goalView(db, await loadProject(db, projectId));
}

export async function setGoal(db: Db, core: CoreService, userId: string, projectId: string, input: GoalInput): Promise<ProjectView["goal"]> {
  await requireOwner(db, core, userId, projectId);
  const row = await db.project.update({ where: { id: projectId }, data: { goalAmount: input.goalAmount, goalTitle: input.goalTitle } });
  return goalView(db, row);
}

/** Newest first, max 50, only for followed projects. Backers-only items need owner or backer access to that project. */
export async function listFeed(db: Db, core: CoreService, userId: string): Promise<FeedItemView[]> {
  const follows = await db.follow.findMany({ where: { userId } });
  if (follows.length === 0) return [];
  const projects = await db.project.findMany({ where: { id: { in: follows.map((f) => f.projectId) } } });
  const allowed: string[] = [];
  for (const p of projects) if (await canReadBackers(core, userId, p)) allowed.push(p.id);
  const items = await db.feedItem.findMany({
    where: { projectId: { in: projects.map((p) => p.id) }, OR: [{ type: { not: BACKERS_TYPE } }, { projectId: { in: allowed } }] },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
  });
  const names = new Map(projects.map((p) => [p.id, p.name]));
  return items.map((i) => ({ id: i.id, projectId: i.projectId, projectName: names.get(i.projectId) ?? "", type: i.type, title: i.title, url: i.url, createdAt: i.createdAt.toISOString() }));
}
