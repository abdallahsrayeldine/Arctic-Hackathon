// Fixture (demo) data used only when NEXT_PUBLIC_FIXTURES=1 and the real route is missing.
// The UI labels anything served from here with a "fixture data" badge.
import type { CheckoutView, DashboardView, IdeaView, PlayView, ProjectView, ReleaseView, ResearchView } from "../contracts/api";
import { SEED } from "../contracts/seed-ids";
import type { User } from "../contracts/types";
import type { CommentItem, CommunityItem, DevlogItem, JamItem, StoreResult } from "./api";

const NOW = "2026-12-03T12:00:00.000Z";

const personas = (): User[] => [
  { id: SEED.users.member, name: "Mira (member)", role: "member" },
  { id: SEED.users.supporter, name: "Sam (supporter)", role: "supporter" },
  { id: SEED.users.developer, name: "Dev Dana (developer)", role: "developer" },
];

const communities = (): CommunityItem[] => [
  { id: SEED.communities.modding, name: "Modding & Merging", description: "Mash two games or apps into one new thing.", ideaCount: 1 },
  { id: SEED.communities.porting, name: "Game Porting", description: "Bring games to platforms they never reached.", ideaCount: 1 },
  { id: SEED.communities.revival, name: "App Revival", description: "Revive abandoned apps and services.", ideaCount: 1 },
];

const ideas = (communityId: string): IdeaView[] => {
  const base = { voteTarget: 25, voted: false, projectId: null as string | null };
  if (communityId === SEED.communities.porting)
    return [{ id: "i_port", communityId, title: "Port a 90s dungeon crawler to the browser", body: "Open-source engine exists; needs a WebAssembly build.", votes: 9, ...base }];
  if (communityId === SEED.communities.revival)
    return [{ id: "i_revive", communityId, title: "Revive a retired podcast player", body: "Abandoned in 2021, source still public.", votes: 6, ...base }];
  return [{ id: SEED.idea, communityId: SEED.communities.modding, title: "Snake x 2048", body: "Snake where eating merges numbered tiles like 2048.", votes: 18, voteTarget: 25, voted: false, projectId: SEED.project }];
};

const project = (): ProjectView => ({
  id: SEED.project, name: "Snake x 2048", summary: "Snake meets 2048: eat tiles, merge numbers, grow longer.",
  communityId: SEED.communities.modding, developerId: SEED.developer,
  goal: { title: "Polish the first playable beta", amountCents: 50000, raisedCents: 12500 },
  tiers: [{ kind: "backer", priceCents: 1000 }, { kind: "beta", priceCents: 800 }, { kind: "premium", priceCents: 1500 }],
  rewards: [{ id: "r_fixture", minAmountCents: 1000, description: "Your name in the credits", remaining: 20 }],
  access: { backer: false, stable: false, beta: false, sandbox: false },
  following: false, demoReleaseId: "rel_fixture",
});

const devlogs = (): DevlogItem[] => [
  { id: "dl_1", title: "Prototype merges tiles", body: "The core merge rule works. Next: scoring.", visibility: "public", createdAt: NOW },
  { id: "dl_2", title: "Backer note: roadmap draft", body: "Backers vote on the roadmap this week.", visibility: "backers", createdAt: NOW, locked: true },
];

const jams = (): JamItem[] => [{
  id: "jam_fixture", communityId: SEED.communities.modding, theme: "Two games, one board",
  startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2026-12-20T00:00:00.000Z",
  entries: [{ projectId: SEED.project, projectName: "Snake x 2048", votes: 3, voted: false }],
}];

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
  personas, communities, ideas, project, devlogs, jams, dashboard, pulse, radar, developers, release, play, store, checkout,
  projects: (): ProjectView[] => [project()],
  comments: (): CommentItem[] => [{ id: "c_1", body: "Would play this today.", authorName: "Sam", createdAt: NOW }],
  currentUser: (): User => personas()[0]!,
  personaById: (userId: string): User => personas().find((p) => p.id === userId) ?? personas()[0]!,
  createdCommunity: (b: { name: string; description: string }): CommunityItem => ({ id: "c_new", ...b, ideaCount: 0 }),
  createdIdea: (b: { communityId: string; title: string; body: string }): IdeaView => ({ id: "i_new", voteTarget: 25, votes: 1, voted: true, projectId: null, ...b }),
  votedIdea: (ideaId: string): IdeaView => ({ ...(ideas(SEED.communities.modding)[0]!), id: ideaId, votes: 19, voted: true }),
  createdComment: (body: string): CommentItem => ({ id: "c_new", body, authorName: "You", createdAt: NOW }),
  createdProject: (b: { communityId: string; ideaId: string | null; name: string; summary: string }): ProjectView => ({ ...project(), id: "p_new", name: b.name, summary: b.summary, communityId: b.communityId, goal: null, rewards: [], demoReleaseId: null }),
  createdDevlog: (b: { title: string; body: string; visibility: "public" | "backers" }): DevlogItem => ({ id: "dl_new", ...b, createdAt: NOW }),
  createdJam: (b: { communityId: string; theme: string; startsAt: string; endsAt: string }): JamItem => ({ id: "jam_new", ...b, entries: [] }),
};
