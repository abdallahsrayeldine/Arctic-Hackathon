// Fixture (demo) data used only when NEXT_PUBLIC_FIXTURES=1 and the real route is missing.
// The UI labels anything served from here with a "fixture data" badge.
// Shapes and ids mirror the real API responses and src/core/seed-data.ts.
import type { CheckoutView, DashboardView, IdeaView, PlayView, ProjectView, ReleaseView, ResearchView } from "../contracts/api";
import { SEED } from "../contracts/seed-ids";
import type { User } from "../contracts/types";
import type { CommentItem, CommunityItem, DevlogItem, FeedItem, JamEntryItem, JamItem, StoreResult } from "./api";

const NOW = "2026-12-03T12:00:00.000Z";
const DAY = 86_400_000;
const at = (offsetMs: number) => new Date(Date.parse(NOW) + offsetMs).toISOString();

// Same ids as the seed (src/core/seed-data.ts SEED_EXTRA); kept local so UI code never imports src/core.
const IDEA_PORTING = "i_porting_demo";
const IDEA_REVIVAL = "i_revival_demo";
const REWARD_ID = "r_snake2048_supporter";
const JAM_ID = "j_modding_demo";

const personas = (): User[] => [
  { id: SEED.users.member, name: "Mia", role: "member" },
  { id: SEED.users.supporter, name: "Sam", role: "supporter" },
  { id: SEED.users.developer, name: "Dev", role: "developer" },
];

const communities = (): CommunityItem[] => [
  { id: SEED.communities.modding, name: "Modding & Merging", kind: "modding", description: "Merge two classic games into something new, then build it together.", creatorId: SEED.users.member, createdAt: at(-7 * DAY), ideaCount: 1 },
  { id: SEED.communities.porting, name: "Game Porting", kind: "general", description: "Bring games to the platforms players ask for.", creatorId: SEED.users.member, createdAt: at(-7 * DAY), ideaCount: 1 },
  { id: SEED.communities.revival, name: "App Revival", kind: "general", description: "Revive apps that were left behind.", creatorId: SEED.users.member, createdAt: at(-7 * DAY), ideaCount: 1 },
];

const ideas = (communityId: string): IdeaView[] => {
  const base = { voteTarget: 25, voted: false, projectId: null as string | null };
  if (communityId === SEED.communities.porting)
    return [{ id: IDEA_PORTING, communityId, title: "Bring a classic puzzle game to the browser", body: "A small desktop puzzle game, playable in any browser without an install.", votes: 4, ...base }];
  if (communityId === SEED.communities.revival)
    return [{ id: IDEA_REVIVAL, communityId, title: "Revive an offline notes app", body: "A simple notes app that stopped receiving updates, brought back and kept working.", votes: 3, ...base }];
  return [{ id: SEED.idea, communityId: SEED.communities.modding, title: "Snake x 2048", body: "Eat tiles and merge them. Equal numbers combine as the snake grows.", votes: 11, voteTarget: 25, voted: false, projectId: SEED.project }];
};

const project = (): ProjectView => ({
  id: SEED.project, name: "Snake 2048", summary: "Snake meets 2048: eat numbered tiles and merge equal ones.",
  communityId: SEED.communities.modding, developerId: SEED.developer,
  goal: { title: "Polish the game and add touch controls", amountCents: 50_000, raisedCents: 1000 },
  tiers: [{ kind: "backer", priceCents: 1000 }, { kind: "beta", priceCents: 800 }, { kind: "premium", priceCents: 1500 }],
  rewards: [{ id: REWARD_ID, minAmountCents: 2500, description: "Your name in the game credits", remaining: 20 }],
  access: { backer: false, stable: false, beta: false, sandbox: false },
  following: false, demoReleaseId: "rel_fixture",
});

// The real API omits backers-only entries for viewers without access. The fixture keeps one as a locked, body-less placeholder so the UI lock state can be exercised.
const devlogs = (): DevlogItem[] => [
  { id: "dl_snake2048_backers", projectId: SEED.project, title: "Backer preview notes", body: "", visibility: "backers", locked: true, createdAt: at(-1 * DAY) },
  { id: "dl_snake2048_public", projectId: SEED.project, title: "Kickoff", body: "Starting from the community idea: snake movement plus tile merging.", visibility: "public", createdAt: at(-2 * DAY) },
];

const jamEntries = (): JamEntryItem[] => [{ projectId: SEED.project, projectName: "Snake 2048", votes: 3 }];

const jams = (): JamItem[] => [{
  id: JAM_ID, communityId: SEED.communities.modding, theme: "Merge two classic games into one",
  startsAt: at(-1 * DAY), endsAt: at(14 * DAY), status: "open", entryCount: 1, entries: jamEntries(),
}];

const feed = (): FeedItem[] => [
  { id: "f_fixture_2", projectId: SEED.project, projectName: "Snake 2048", type: "devlog", title: "Kickoff", url: null, createdAt: at(-2 * DAY) },
];

const dashboard = (): DashboardView => ({
  developer: { id: SEED.developer, plan: "free", hasStore: false, commissionPercent: null, claimUrl: null, claimToken: null, splitStatus: "missing" },
  usage: { research: [1, 5], agentTest: [0, 1], sandboxMinutes: [0, 30] },
  sales: [{ projectId: SEED.project, tier: "backer", amountCents: 1000, commissionCents: 100, splitStatus: "calculated", createdAt: NOW }],
});

const pulse = (): ResearchView => ({
  cached: false, generatedAt: NOW,
  items: [
    { group: "likes", text: "Players love short rounds with a twist on a classic.", sources: ["https://news.ycombinator.com/item?id=1"], note: "fixture" },
    { group: "dislikes", text: "Merge games that punish mistakes too harshly.", sources: ["https://www.reddit.com/r/WebGames/"] },
    { group: "requests", text: "Asked for: daily seeded boards and a leaderboard.", sources: ["https://github.com/topics/2048-game"] },
  ],
});

const radar = (): ResearchView => ({
  cached: false, generatedAt: NOW,
  items: [
    { group: "ideas", text: "Tetris x Minesweeper: similar found (3 public repos).", sources: ["https://github.com/topics/tetris"] },
    { group: "ideas", text: "Pong x Wordle: no close match found.", sources: [] },
  ],
});

const developers = (): ResearchView => ({
  cached: false, generatedAt: NOW,
  items: [{ group: "developers", text: "open-2048-snake (public repo, TypeScript)", sources: ["https://github.com/topics/snake-game"] }],
});

const release = (): ReleaseView => ({
  id: "rel_fixture", version: "0.1.0", stage: "beta", checkStatus: "passed", published: true,
  report: { summary: "Release checked in the sandbox; the agent played 3 rounds.", bugs: [{ title: "Tile overlaps at board edge", steps: "Merge on the last column", severity: "low" }], funNotes: "Merging while growing feels great.", findings: ["No network access attempted", "Build succeeded"] },
});

const play = (): PlayView => ({ url: "about:blank#mock-sandbox", kind: "mock", expiresAt: null });
const store = (): StoreResult => ({ splitStatus: "calculated", claimUrl: null, claimToken: null });
const checkout = (): CheckoutView => ({ checkoutUrl: "/checkout/success?fixture=1" });

export const fixtures = {
  personas, communities, ideas, project, devlogs, jams, jamEntries, feed, dashboard, pulse, radar, developers, release, play, store, checkout,
  projects: (): ProjectView[] => [project()],
  comments: (): CommentItem[] => [{ id: "c_1", userId: SEED.users.supporter, userName: "Sam", body: "Would play this today.", createdAt: NOW }],
  currentUser: (): User => personas()[0]!,
  personaById: (userId: string): User => personas().find((p) => p.id === userId) ?? personas()[0]!,
  createdCommunity: (b: { name: string; description: string }): CommunityItem => ({ id: "c_new", ...b, kind: "general", creatorId: SEED.users.member, createdAt: NOW, ideaCount: 0 }),
  createdIdea: (b: { communityId: string; title: string; body: string }): IdeaView => ({ id: "i_new", voteTarget: 25, votes: 1, voted: true, projectId: null, ...b }),
  votedIdea: (ideaId: string): IdeaView => ({ ...(ideas(SEED.communities.modding)[0]!), id: ideaId, votes: 12, voted: true }),
  createdComment: (body: string): CommentItem => ({ id: "c_new", userId: SEED.users.member, userName: "You", body, createdAt: NOW }),
  createdProject: (b: { communityId: string; ideaId: string | null; name: string; summary: string }): ProjectView => ({ ...project(), id: "p_new", name: b.name, summary: b.summary, communityId: b.communityId, goal: null, rewards: [], demoReleaseId: null }),
  createdDevlog: (b: { title: string; body: string; visibility: "public" | "backers" }): DevlogItem => ({ id: "dl_new", projectId: SEED.project, ...b, createdAt: NOW }),
  createdJam: (b: { communityId: string; theme: string; startsAt: string; endsAt: string }): JamItem => ({ id: "jam_new", ...b, status: "open", entryCount: 0, entries: [] }),
};
