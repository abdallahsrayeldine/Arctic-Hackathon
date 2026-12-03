import { vi } from "vitest";
import { createFakeCore } from "../../src/core/fake";
import { createHandlers, type HandlerDeps } from "../../src/sandbox/handlers";
import { newStore } from "../../src/sandbox/release";
import type { BoatClient } from "../../src/sandbox/boat";

export function fakeBoat(files: Record<string, string> = {}, opts: { mode?: "live" | "mock"; setup?: "done" | "failed" } = {}) {
  const creates: any[] = []; const removed: string[] = []; const prompts: string[] = [];
  const boat: BoatClient = {
    mode: opts.mode ?? "live",
    create: vi.fn(async (spec) => { creates.push(spec); return { id: `sb${creates.length}`, state: "running", setupStatus: "pending" as const, setupError: null }; }),
    get: vi.fn(async (id) => ({ id, state: "running", setupStatus: opts.setup ?? "done", setupError: null })),
    exec: vi.fn(async () => ({ exitCode: 0, stdout: "", stderr: "" })),
    writeFile: vi.fn(async () => {}),
    readFile: vi.fn(async (_id, p) => { if (!(p in files)) throw new Error("nf"); return files[p]; }),
    host: vi.fn(async (id, port) => `https://hosted.example/${id}/${port}?token=SECRETTOKEN`),
    desktop: vi.fn(async () => "d"),
    prompt: vi.fn(async (_id, p) => { prompts.push(p); return { promptId: "pr1" }; }),
    stop: vi.fn(async () => {}),
    remove: vi.fn(async (id) => { removed.push(id); }),
  };
  return { boat, creates, removed, prompts };
}

export function setup(boatOpts: Parameters<typeof fakeBoat>) {
  const core = createFakeCore();
  const fb = fakeBoat(...boatOpts);
  const commerce = { openBackerTier: vi.fn(async () => {}), openSubscriptionTiers: vi.fn(async () => {}), isSplitHealthy: vi.fn(async () => true) };
  const pending: Promise<void>[] = [];
  const deps: HandlerDeps = {
    core, boat: fb.boat, commerce, store: newStore(), sleep: async () => {}, setupTimeoutMs: 1000, pollMs: 1, testTimeoutMs: 20,
    background: (fn) => { pending.push(fn()); }, boxes: new Map(), demoOrigin: "http://localhost:4001", now: () => Date.now(),
  };
  return { core, commerce, deps, h: createHandlers(deps), settle: () => Promise.all(pending), ...fb };
}
