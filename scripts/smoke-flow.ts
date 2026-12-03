// Walks the demo path against a RUNNING server and prints PASS / FAIL / SKIP per step. Run by hand:
//   npx tsx scripts/smoke-flow.ts            (read-only plus net-zero vote toggles)
//   npx tsx scripts/smoke-flow.ts --write    (also posts one comment)
// Needs the seeded database (npm run db:push && npm run db:seed). Prints no secrets.
import { SEED } from "../src/contracts/seed-ids";

const BASE = process.env.APP_URL || "http://localhost:3000";
const WRITE = process.argv.includes("--write");
type Envelope = { ok: boolean; data?: any; error?: { code: string; message: string } };
class Skip extends Error {}

async function call(method: string, path: string, uid?: string, body?: unknown): Promise<{ status: number; json: Envelope }> {
  const res = await fetch(BASE + path, {
    method,
    headers: { "content-type": "application/json", ...(uid ? { "x-user-id": uid } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json: Envelope;
  try { json = (await res.json()) as Envelope; } catch { json = { ok: false, error: { code: "not_json", message: `HTTP ${res.status}` } }; }
  return { status: res.status, json };
}
const must = (cond: unknown, msg: string) => { if (!cond) throw new Error(msg); };
/** A route owned by another agent that is not on this build yet counts as a skip, not a failure. */
const skipIfMissing = (r: { status: number }, what: string) => { if (r.status === 404) throw new Skip(`${what} not available on this build`); };

let failed = 0;
async function step(name: string, fn: () => Promise<void>) {
  try { await fn(); console.log(`PASS  ${name}`); }
  catch (e) {
    if (e instanceof Skip) console.log(`SKIP  ${name}: ${e.message}`);
    else { failed++; console.log(`FAIL  ${name}: ${e instanceof Error ? e.message : String(e)}`); }
  }
}

async function main() {
  console.log(`smoke-flow against ${BASE} (demo data; ${WRITE ? "write mode" : "read-mostly"})`);

  await step("server answers and personas are seeded", async () => {
    const r = await call("GET", "/api/session?list=1");
    must(r.json.ok, `GET /api/session?list=1 -> ${r.status} ${r.json.error?.message ?? ""}`);
    const ids = (r.json.data as { id: string }[]).map((u) => u.id);
    for (const id of Object.values(SEED.users)) must(ids.includes(id), `persona ${id} missing (run npm run db:seed)`);
  });

  await step("signed-out visitor gets 401 from /api/session", async () => {
    const r = await call("GET", "/api/session");
    must(r.status === 401, `expected 401, got ${r.status}`);
  });

  await step("three communities are seeded", async () => {
    const r = await call("GET", "/api/communities");
    must(r.json.ok, `status ${r.status}`);
    const ids = (r.json.data as { id: string }[]).map((c) => c.id);
    for (const id of Object.values(SEED.communities)) must(ids.includes(id), `community ${id} missing`);
  });

  await step("Snake x 2048 idea is listed with votes", async () => {
    const r = await call("GET", `/api/ideas?communityId=${SEED.communities.modding}`);
    must(r.json.ok, `status ${r.status}`);
    const idea = (r.json.data as { id: string; votes: number }[]).find((i) => i.id === SEED.idea);
    must(idea, "idea not found");
    must(idea!.votes > 0, "idea has no votes");
  });

  await step("vote toggles on and off for a member (net zero)", async () => {
    const before = await call("GET", `/api/ideas?communityId=${SEED.communities.modding}`, SEED.users.member);
    const was = (before.json.data as { id: string; votes: number; voted: boolean }[]).find((i) => i.id === SEED.idea)!;
    const a = await call("POST", `/api/ideas/${SEED.idea}/vote`, SEED.users.member);
    must(a.json.ok && a.json.data.voted === !was.voted, "first toggle did not flip voted");
    must(a.json.data.votes === was.votes + (was.voted ? -1 : 1), "vote count did not move by one");
    const b = await call("POST", `/api/ideas/${SEED.idea}/vote`, SEED.users.member);
    must(b.json.ok && b.json.data.voted === was.voted && b.json.data.votes === was.votes, "second toggle did not restore");
  });

  await step("voting needs a signed-in user", async () => {
    const r = await call("POST", `/api/ideas/${SEED.idea}/vote`);
    must(r.status === 401, `expected 401, got ${r.status}`);
  });

  await step("comment can be posted and read (--write)", async () => {
    if (!WRITE) throw new Skip("pass --write to post a comment");
    const p = await call("POST", `/api/ideas/${SEED.idea}/comments`, SEED.users.member, { body: "smoke-flow comment" });
    must(p.json.ok, `post -> ${p.status} ${p.json.error?.message ?? ""}`);
    const g = await call("GET", `/api/ideas/${SEED.idea}/comments`);
    must(g.json.ok && (g.json.data as { body: string }[]).some((c) => c.body === "smoke-flow comment"), "comment not listed");
  });

  await step("project page: goal and reward visible, visitor has no paid access", async () => {
    const r = await call("GET", `/api/projects/${SEED.project}`);
    must(r.json.ok, `status ${r.status}`);
    const p = r.json.data;
    must(p.goal && p.goal.amountCents > 0, "no funding goal");
    must(p.rewards.length >= 1, "no reward");
    must(!p.access.backer && !p.access.beta && !p.access.sandbox, "anonymous visitor has access");
  });

  await step("backers-only devlogs are hidden from a visitor", async () => {
    const pub = await call("GET", `/api/projects/${SEED.project}/devlogs`);
    const own = await call("GET", `/api/projects/${SEED.project}/devlogs`, SEED.users.developer);
    must(pub.json.ok && own.json.ok, "devlogs request failed");
    const visible = (pub.json.data as unknown[]).length, all = (own.json.data as unknown[]).length;
    must(all > visible, `owner sees ${all}, visitor sees ${visible}; expected the owner to see more`);
  });

  await step("developer dashboard: own data only, no secrets", async () => {
    const r = await call("GET", "/api/me", SEED.users.developer);
    must(r.json.ok, `status ${r.status}`);
    must(r.json.data.developer.plan === "free", "seeded developer should start on Free");
    must(!/Enc"/.test(JSON.stringify(r.json.data)), "response contains an *Enc field");
    const other = await call("GET", "/api/me", SEED.users.member);
    must(other.status === 403, `member got ${other.status}, expected 403`);
  });

  await step("Free plan allows only one project", async () => {
    const r = await call("POST", "/api/projects", SEED.users.developer, {
      communityId: SEED.communities.porting, ideaId: null, name: "Second project", summary: "limit check", repoUrl: "https://example.com/repo",
    });
    must(r.status === 403 && r.json.error?.code === "plan_limit", `expected 403 plan_limit, got ${r.status} ${r.json.error?.code ?? ""}`);
  });

  await step("a Merge Jam is open in Modding & Merging", async () => {
    const r = await call("GET", `/api/jams?communityId=${SEED.communities.modding}`);
    skipIfMissing(r, "/api/jams");
    must(r.json.ok && (r.json.data as { status: string }[]).some((j) => j.status === "open"), "no open jam");
  });

  await step("Community Pulse (Keenable, owned by Agent 4)", async () => {
    const r = await call("GET", `/api/ideas/${SEED.idea}/pulse`, SEED.users.developer);
    skipIfMissing(r, "pulse route");
    must(r.json.ok, `status ${r.status} ${r.json.error?.message ?? ""}`);
    console.log(`      pulse returned ${(r.json.data.items ?? []).length} items (mock unless KEENABLE_API_KEY is set)`);
  });

  await step("Free store onboarding (CREEM, owned by Agent 3)", async () => {
    if (!process.env.CREEM_PLATFORM_API_KEY) throw new Skip("no CREEM key in this shell: partner call not tried");
    const r = await call("POST", "/api/developers/store", SEED.users.developer, { commissionPercent: 10, consent: true });
    skipIfMissing(r, "store route");
    must(r.json.ok, `status ${r.status} ${r.json.error?.message ?? ""}`);
    console.log(`      splitStatus: ${r.json.data.splitStatus}`);
  });

  console.log(failed ? `\n${failed} step(s) FAILED` : "\nall steps passed or were skipped (SKIP means not verified)");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error("smoke-flow crashed:", e instanceof Error ? e.message : e); process.exit(1); });
