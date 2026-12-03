// Merge Jams (feature 13): theme + dates, entries, one vote per member per entry. Badge/featured only, no money.
import { Prisma } from "@prisma/client";
import { HttpError } from "../http";
import type { Db } from "../db";

export type JamStatus = "upcoming" | "open" | "ended";
export interface JamView { id: string; communityId: string; theme: string; startsAt: string; endsAt: string; status: JamStatus; entryCount: number }
export interface JamEntryView { projectId: string; projectName: string; votes: number }
export interface NewJam { communityId: string; theme: string; startsAt: Date; endsAt: Date }

export function jamStatus(jam: { startsAt: Date; endsAt: Date }, now: Date = new Date()): JamStatus {
  if (now < jam.startsAt) return "upcoming";
  return now < jam.endsAt ? "open" : "ended";
}

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

const toView = (j: { id: string; communityId: string; theme: string; startsAt: Date; endsAt: Date }, entryCount: number, now: Date): JamView => ({
  id: j.id, communityId: j.communityId, theme: j.theme,
  startsAt: j.startsAt.toISOString(), endsAt: j.endsAt.toISOString(),
  status: jamStatus(j, now), entryCount,
});

async function requireJam(db: Db, jamId: string) {
  const jam = await db.jam.findUnique({ where: { id: jamId } });
  if (!jam) throw new HttpError(404, "not_found", "Jam not found.");
  return jam;
}

export async function listJams(db: Db, communityId?: string, now: Date = new Date()): Promise<JamView[]> {
  const jams = await db.jam.findMany({ where: communityId ? { communityId } : {}, orderBy: { startsAt: "desc" } });
  const counts = await db.jamEntry.groupBy({ by: ["jamId"], where: { jamId: { in: jams.map((j) => j.id) } }, _count: { _all: true } });
  const byJam = new Map(counts.map((c) => [c.jamId, c._count._all]));
  return jams.map((j) => toView(j, byJam.get(j.id) ?? 0, now));
}

/** Only the community's creator may open a jam. */
export async function createJam(db: Db, userId: string, input: NewJam, now: Date = new Date()): Promise<JamView> {
  if (!(input.endsAt > input.startsAt)) throw new HttpError(400, "invalid_body", "endsAt must be after startsAt.");
  const community = await db.community.findUnique({ where: { id: input.communityId } });
  if (!community) throw new HttpError(404, "not_found", "Community not found.");
  if (community.creatorId !== userId) throw new HttpError(403, "forbidden", "Only the community creator can start a jam.");
  const jam = await db.jam.create({ data: input });
  return toView(jam, 0, now);
}

export async function listEntries(db: Db, jamId: string): Promise<JamEntryView[]> {
  await requireJam(db, jamId);
  const entries = await db.jamEntry.findMany({ where: { jamId } });
  const projectIds = entries.map((e) => e.projectId);
  const [projects, votes] = await Promise.all([
    db.project.findMany({ where: { id: { in: projectIds } }, select: { id: true, name: true } }),
    db.jamVote.groupBy({ by: ["projectId"], where: { jamId }, _count: { _all: true } }),
  ]);
  const names = new Map(projects.map((p) => [p.id, p.name]));
  const tally = new Map(votes.map((v) => [v.projectId, v._count._all]));
  return entries
    .map((e) => ({ projectId: e.projectId, projectName: names.get(e.projectId) ?? "", votes: tally.get(e.projectId) ?? 0 }))
    .sort((a, b) => b.votes - a.votes || a.projectName.localeCompare(b.projectName));
}

/** Only the developer who owns the project, only while the jam is open, once per project. */
export async function enterJam(db: Db, userId: string, jamId: string, projectId: string, now: Date = new Date()): Promise<JamEntryView> {
  const jam = await requireJam(db, jamId);
  const project = await db.project.findUnique({ where: { id: projectId } });
  if (!project) throw new HttpError(404, "not_found", "Project not found.");
  const developer = await db.developer.findUnique({ where: { userId } });
  if (!developer || developer.id !== project.developerId) throw new HttpError(403, "forbidden", "Only the project's developer can enter it.");
  if (project.communityId !== jam.communityId) throw new HttpError(400, "wrong_community", "The project belongs to another community.");
  if (jamStatus(jam, now) !== "open") throw new HttpError(409, "jam_closed", "This jam is not open for entries.");
  try {
    await db.jamEntry.create({ data: { jamId, projectId } });
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, "already_entered", "This project is already entered.");
    throw e;
  }
  return { projectId, projectName: project.name, votes: 0 };
}

/** One vote per member per entry, only while the jam is open; developers cannot vote for their own project. */
export async function voteEntry(db: Db, userId: string, jamId: string, projectId: string, now: Date = new Date()): Promise<{ projectId: string; votes: number }> {
  const jam = await requireJam(db, jamId);
  if (jamStatus(jam, now) !== "open") throw new HttpError(409, "jam_closed", "This jam is not open for voting.");
  const entry = await db.jamEntry.findUnique({ where: { jamId_projectId: { jamId, projectId } } });
  if (!entry) throw new HttpError(404, "not_found", "That project is not entered in this jam.");
  const project = await db.project.findUnique({ where: { id: projectId }, select: { developerId: true } });
  const owner = project ? await db.developer.findUnique({ where: { id: project.developerId }, select: { userId: true } }) : null;
  if (owner?.userId === userId) throw new HttpError(403, "self_vote", "You cannot vote for your own project.");
  try {
    await db.jamVote.create({ data: { jamId, projectId, userId } });
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, "already_voted", "You already voted for this entry.");
    throw e;
  }
  return { projectId, votes: await db.jamVote.count({ where: { jamId, projectId } }) };
}
