// Owner: Agent 1. Seed the demo data using the ids in src/contracts/seed-ids.ts. Idempotent.
import { getPrisma } from "../src/core/db";
import { seedDemo } from "../src/core/seed-data";

const db = getPrisma();
try {
  await seedDemo(db);
  const [users, communities, ideas, votes, projects, jams] = await Promise.all([
    db.user.count(),
    db.community.count(),
    db.idea.count(),
    db.vote.count(),
    db.project.count(),
    db.jam.count(),
  ]);
  console.log("Seeded demo data (not real users or sales):");
  console.log(`  users ${users}, communities ${communities}, ideas ${ideas}, votes ${votes}, projects ${projects}, jams ${jams}`);
} finally {
  await db.$disconnect();
}
