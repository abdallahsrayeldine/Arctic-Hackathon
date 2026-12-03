// Owner: Agent 4. Premium sandbox play. Sandbox URLs are returned only to the authorized caller and never logged.
import type { CoreService } from "../contracts/core";
import type { PlayView } from "../contracts/api";
import type { BoatClient } from "./boat";
import { parseRepoUrl, parseSubdir } from "./validate";

export const PLAY_MINUTES = 10;
export const PLAY_PORT = 8080;
interface Running { boxId: string; url: string; kind: PlayView["kind"]; expiresAt: number }
/** A box being created right now; concurrent callers share this promise. */
interface Pending { pending: Promise<PlayResult> }
export type PlayBoxes = Map<string, Running | Pending>;

export interface PlayDeps {
  core: CoreService; boat: BoatClient; boxes: PlayBoxes; demoOrigin: string; now: () => number;
  sleep: (ms: number) => Promise<void>; setupTimeoutMs: number; pollMs: number;
}
export type PlayResult = { ok: true; view: PlayView } | { ok: false; status: number; code: string; message: string };
const fail = (status: number, code: string, message: string): PlayResult => ({ ok: false, status, code, message });
const q = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;

function buildPlayScript(repoUrl: string, subdir: string): string {
  const repo = parseRepoUrl(repoUrl), sub = parseSubdir(subdir);
  if (!repo || sub === null) throw new Error("invalid repository");
  return ["#!/usr/bin/env bash", "set -u", `git clone --depth 1 ${q(repo.url)} /home/user/repo || exit 1`, `cd /home/user/repo${sub ? `/${q(sub)}` : ""} || exit 1`,
    `nohup python3 -m http.server ${PLAY_PORT} --bind 0.0.0.0 > /home/user/serve.log 2>&1 &`, "sleep 1", ""].join("\n");
}

async function drop(d: PlayDeps, r: { boxId: string }) {
  try { await d.boat.stop(r.boxId); } catch { /* ignore */ }
  try { await d.boat.remove(r.boxId); } catch { /* ignore */ }
}

export async function play(d: PlayDeps, userId: string | null, releaseId: string): Promise<PlayResult> {
  if (!userId) return fail(401, "unauthenticated", "Pick a persona first.");
  const user = await d.core.getUser(userId);
  if (!user) return fail(401, "unauthenticated", "Unknown user.");
  const rel = await d.core.getRelease(releaseId);
  if (!rel) return fail(404, "not_found", "Release not found.");
  if (!(await d.core.hasAccess(user.id, rel.projectId, "sandbox"))) return fail(403, "forbidden", "Premium access is required to play in the sandbox.");
  if (!rel.published || rel.checkStatus !== "passed") return fail(409, "not_checked", "This release has not passed its check.");
  const project = await d.core.getProject(rel.projectId);
  if (!project) return fail(404, "not_found", "Project not found.");

  const existing = d.boxes.get(releaseId);
  if (existing && "pending" in existing) return existing.pending;
  if (existing && existing.expiresAt > d.now()) {
    return { ok: true, view: { url: existing.url, kind: existing.kind, expiresAt: new Date(existing.expiresAt).toISOString() } };
  }
  if (existing) { d.boxes.delete(releaseId); await drop(d, existing); }

  const pending = start(d, releaseId, project.developerId, rel.repoUrl, rel.subdir);
  d.boxes.set(releaseId, { pending });
  try { return await pending; }
  finally { const cur = d.boxes.get(releaseId); if (cur && "pending" in cur && cur.pending === pending) d.boxes.delete(releaseId); }
}

/** Creates the box, then charges quota (only after a successful create), then registers it with an expiry timer. */
async function start(d: PlayDeps, releaseId: string, developerId: string, repoUrl: string, subdir: string): Promise<PlayResult> {
  const expiresAt = d.now() + PLAY_MINUTES * 60_000;
  const register = (r: Running): PlayResult => {
    d.boxes.set(releaseId, r);
    const t = setTimeout(() => { if (d.boxes.get(releaseId) === r) { d.boxes.delete(releaseId); void drop(d, r); } }, PLAY_MINUTES * 60_000);
    (t as unknown as { unref?: () => void }).unref?.();
    return { ok: true, view: { url: r.url, kind: r.kind, expiresAt: new Date(expiresAt).toISOString() } };
  };
  const charge = async () => (await d.core.consumeQuota(developerId, "sandboxMinutes", PLAY_MINUTES)).ok;
  const noQuota = () => fail(429, "quota_exceeded", "The developer's sandbox minutes are used up.");

  if (d.boat.mode === "mock") {
    if (!(await charge())) return noQuota();
    const url = `${d.demoOrigin.replace(/\/$/, "")}/${encodeURIComponent(process.env.DEMO_SLUG || "snake2048")}/`; // the demo server serves slugs, not release ids
    return register({ boxId: "mock", url, kind: "mock", expiresAt });
  }
  let boxId: string | null = null;
  let charged = false;
  try {
    // Spec has no ttl field, so the timer above and the expiry check on the next call stop the box.
    const box = await d.boat.create({ labels: { purpose: "play", release: releaseId }, setupScript: buildPlayScript(repoUrl, subdir), hostedPorts: [{ port: PLAY_PORT, title: "game" }] });
    boxId = box.id;
    const end = Date.now() + d.setupTimeoutMs;
    for (;;) {
      const s = await d.boat.get(box.id);
      if (s.setupStatus === "done") break;
      if (s.setupStatus === "failed" || Date.now() >= end) throw new Error("setup");
      await d.sleep(d.pollMs);
    }
    if (!(await charge())) { await drop(d, { boxId }); return noQuota(); }
    charged = true;
    await d.core.saveSandboxRun({ releaseId, boatId: box.id, state: "play", url: null });
    const url = await d.boat.host(box.id, PLAY_PORT);
    return register({ boxId: box.id, url, kind: "hosted", expiresAt });
  } catch {
    if (boxId) await drop(d, { boxId });
    if (charged) await d.core.refundQuota(developerId, "sandboxMinutes", PLAY_MINUTES).catch(() => {});
    return fail(502, "sandbox_unavailable", "The sandbox could not be started.");
  }
}
