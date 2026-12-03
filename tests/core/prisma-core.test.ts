// The shared CoreService contract, run against the Prisma implementation with a clean seeded database per call.
import { afterAll } from "vitest";
import { createPrismaCore } from "../../src/core/prisma-core";
import { coreContract } from "../fakes/core-contract";
import { closeDb, freshDb } from "./helpers";

coreContract("prisma", async () => createPrismaCore(await freshDb()));

afterAll(closeDb);
