// Owner: Agent 1. Demo data (not real users, sales or claims). Ids come from src/contracts/seed-ids.ts.
import { SEED_PULSE } from "./seed-pulse";
import { SEED } from "../contracts/seed-ids";
import type { Db } from "./db";

// Extra demo ids live here, not in contracts.
export const SEED_EXTRA = {
  voters: Array.from({ length: 11 }, (_, i) => `u_voter_${i + 1}`),
  ideas: { porting: "i_porting_demo", revival: "i_revival_demo" },
  reward: "r_snake2048_supporter",
  devlogs: { public: "dl_snake2048_public", backers: "dl_snake2048_backers" },
  jam: "j_modding_demo",
} as const;

// Self-made game in this repository (games/snake2048); the demo project points at the repo itself.
export const DEMO_REPO_URL = "https://github.com/abdallahsrayeldine/Arctic-Hackathon";

const DAY = 86_400_000;

/** Delete every row from every model, children first, in one transaction. Tables are kept. */
export async function resetDb(db: Db): Promise<void> {
  await db.$transaction([
    db.rewardClaim.deleteMany(),
    db.reward.deleteMany(),
    db.devlog.deleteMany(),
    db.follow.deleteMany(),
    db.report.deleteMany(),
    db.jamVote.deleteMany(),
    db.jamEntry.deleteMany(),
    db.jam.deleteMany(),
    db.feedItem.deleteMany(),
    db.testReport.deleteMany(),
    db.sandboxRun.deleteMany(),
    db.release.deleteMany(),
    db.entitlement.deleteMany(),
    db.sale.deleteMany(),
    db.tier.deleteMany(),
    db.webhookEvent.deleteMany(),
    db.research.deleteMany(),
    db.discount.deleteMany(),
    db.comment.deleteMany(),
    db.vote.deleteMany(),
    db.idea.deleteMany(),
    db.project.deleteMany(),
    db.developer.deleteMany(),
    db.community.deleteMany(),
    db.user.deleteMany(),
  ]);
}

/** Idempotent: fixed ids, upserts for rows, delete-then-create for seed-owned lists. Jam and devlog dates are re-set relative to now. */
export async function seedDemo(db: Db): Promise<void> {
  const now = Date.now();
  const at = (offsetMs: number) => new Date(now + offsetMs);
  const U = SEED.users;
  const C = SEED.communities;

  const users = [
    { id: U.member, name: "Mia", role: "member" },
    { id: U.supporter, name: "Sam", role: "supporter" },
    { id: U.developer, name: "Dev", role: "developer" },
    ...SEED_EXTRA.voters.map((id, i) => ({ id, name: `Voter ${i + 1}`, role: "member" })),
  ];
  const communities = [
    { id: C.modding, name: "Modding & Merging", kind: "modding", description: "Merge two classic games into something new, then build it together." },
    { id: C.porting, name: "Game Porting", kind: "general", description: "Bring games to the platforms players ask for." },
    { id: C.revival, name: "App Revival", kind: "general", description: "Revive apps that were left behind." },
  ];
  const ideas = [
    { id: SEED.idea, communityId: C.modding, title: "Snake x 2048", body: "Eat tiles and merge them. Equal numbers combine as the snake grows.", voters: SEED_EXTRA.voters },
    { id: SEED_EXTRA.ideas.porting, communityId: C.porting, title: "Bring a classic puzzle game to the browser", body: "A small desktop puzzle game, playable in any browser without an install.", voters: SEED_EXTRA.voters.slice(0, 4) },
    { id: SEED_EXTRA.ideas.revival, communityId: C.revival, title: "Revive an offline notes app", body: "A simple notes app that stopped receiving updates, brought back and kept working.", voters: SEED_EXTRA.voters.slice(4, 7) },
  ];

  await db.$transaction(async (tx) => {
    for (const u of users) {
      await tx.user.upsert({ where: { id: u.id }, create: u, update: { name: u.name, role: u.role } });
    }
    for (const c of communities) {
      const data = { ...c, creatorId: U.member };
      await tx.community.upsert({ where: { id: c.id }, create: data, update: data });
    }

    // Ideas and their votes (votes are replaced, so reruns never double count).
    const ideaIds = ideas.map((i) => i.id);
    await tx.vote.deleteMany({ where: { ideaId: { in: ideaIds } } });
    for (const { voters, ...i } of ideas) {
      const data = { ...i, authorId: U.member, voteTarget: 25 };
      await tx.idea.upsert({ where: { id: i.id }, create: data, update: data });
      await tx.vote.createMany({ data: voters.map((userId) => ({ userId, ideaId: i.id })) });
    }

    // Free developer, no store, counters at zero.
    const dev = {
      userId: U.developer,
      bio: "Indie developer of small puzzle and arcade games (demo profile).",
      storeId: null,
      apiKeyEnc: null,
      claimTokenEnc: null,
      webhookSecretEnc: null,
      storeExpiresAt: null,
      splitId: null,
      commissionPercent: null,
      commissionAcceptedAt: null,
      plan: "free",
      planPeriodEnd: null,
      researchUsed: 0,
      agentTestsUsed: 0,
      sandboxMinutesUsed: 0,
      quotaPeriodStart: at(0),
    };
    // update: {} on purpose: re-seeding must never wipe a store, plan or usage created during the demo.
    await tx.developer.upsert({ where: { id: SEED.developer }, create: { id: SEED.developer, ...dev }, update: {} });

    // Project with goal, one reward, two devlogs. No tiers, releases, sales or entitlements.
    const project = {
      developerId: SEED.developer,
      communityId: C.modding,
      ideaId: SEED.idea,
      name: "Snake 2048",
      summary: "Snake meets 2048: eat numbered tiles and merge equal ones.",
      repoUrl: DEMO_REPO_URL,
      rightsConfirmed: true,
      demoReleaseId: null,
      goalAmount: 50_000,
      goalTitle: "Polish the game and add touch controls",
    };
    await tx.project.upsert({ where: { id: SEED.project }, create: { id: SEED.project, ...project }, update: project });

    // Keep the stored quantity on re-seed so claims made during the demo are not undone.
    const reward = { projectId: SEED.project, minAmount: 2500, description: "Your name in the game credits" };
    await tx.reward.upsert({ where: { id: SEED_EXTRA.reward }, create: { id: SEED_EXTRA.reward, ...reward, quantity: 20 }, update: reward });

    await tx.devlog.deleteMany({ where: { projectId: SEED.project } });
    await tx.devlog.createMany({
      data: [
        { id: SEED_EXTRA.devlogs.public, projectId: SEED.project, title: "Kickoff", body: "Starting from the community idea: snake movement plus tile merging.", visibility: "public", createdAt: at(-2 * DAY) },
        { id: SEED_EXTRA.devlogs.backers, projectId: SEED.project, title: "Backer preview notes", body: "Early notes on the merge rules and what is coming in the beta.", visibility: "backers", createdAt: at(-1 * DAY) },
      ],
    });

    // Real captured Pulse for the demo idea. Only created when missing, so a refresh made during the demo survives re-seeding.
    const pulse = SEED_PULSE;
    if (!(await tx.research.findUnique({ where: { key: pulse.key } }))) {
      const urls = Array.from(new Set(pulse.items.flatMap((i) => i.sources)));
      await tx.research.create({ data: { key: pulse.key, type: pulse.type, json: JSON.stringify({ items: pulse.items, generatedAt: pulse.generatedAt }), sources: JSON.stringify(urls) } });
    }

    // Merge Jam, dates always relative to now.
    const jam = { communityId: C.modding, theme: "Merge two classic games into one", startsAt: at(-1 * DAY), endsAt: at(14 * DAY) };
    await tx.jam.upsert({ where: { id: SEED_EXTRA.jam }, create: { id: SEED_EXTRA.jam, ...jam }, update: jam });
  });
}
