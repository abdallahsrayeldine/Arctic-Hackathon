// Rights reports and the per-project release list (Agent 1). Pure functions: db first, core for access checks.
import type { CoreService } from "../../contracts/core";
import type { ReleaseView } from "../../contracts/api";
import type { Need } from "../../contracts/types";
import { serialTx, type Db } from "../db";
import { HttpError } from "../http";

/** Spam guard: one user may file this many reports against one project. */
export const MAX_REPORTS_PER_USER_PROJECT = 5;

export async function createReport(db: Db, userId: string, projectId: string, reason: string): Promise<{ id: string; createdAt: string }> {
  if (!(await db.project.findUnique({ where: { id: projectId }, select: { id: true } }))) throw new HttpError(404, "not_found", "Project not found.");
  // Count and insert in one queued transaction so parallel requests cannot overshoot the cap.
  const row = await serialTx(db, async (tx) => {
    if ((await tx.report.count({ where: { projectId, userId } })) >= MAX_REPORTS_PER_USER_PROJECT) {
      throw new HttpError(429, "too_many_reports", "You have already reported this project several times.");
    }
    return tx.report.create({ data: { projectId, userId, reason } });
  });
  return { id: row.id, createdAt: row.createdAt.toISOString() };
}

/**
 * Releases of one project, newest first. The owner sees every release; everyone else sees only published
 * ones whose stage they hold access for (beta needs beta access, stable needs stable access). `report` is
 * always null here: the full test report is served by GET /api/releases/[id].
 */
export async function listReleases(db: Db, core: CoreService, projectId: string, userId: string | null): Promise<ReleaseView[]> {
  const project = await db.project.findUnique({ where: { id: projectId }, select: { id: true, developerId: true } });
  if (!project) throw new HttpError(404, "not_found", "Project not found.");
  if (!userId) return [];
  const owner = (await core.getDeveloperByUser(userId))?.id === project.developerId;
  const rows = await db.release.findMany({
    where: owner ? { projectId } : { projectId, published: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const allowed = new Map<string, boolean>();
  const out: ReleaseView[] = [];
  for (const r of rows) {
    const stage = r.stage === "stable" ? "stable" : "beta";
    if (!owner) {
      if (!allowed.has(stage)) allowed.set(stage, await core.hasAccess(userId, projectId, stage as Need));
      if (!allowed.get(stage)) continue;
    }
    out.push({ id: r.id, version: r.version, stage, checkStatus: r.checkStatus as ReleaseView["checkStatus"], published: r.published, report: null });
  }
  return out;
}
