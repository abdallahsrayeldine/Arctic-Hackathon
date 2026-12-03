import { createFakeCore } from "../../src/core/fake";
import { coreContract } from "../fakes/core-contract";
coreContract("fake", async () => createFakeCore());
