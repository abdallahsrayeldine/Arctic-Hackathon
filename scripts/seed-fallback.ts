// Optional demo fallback (see src/core/seed-fallback.ts). Run AFTER npm run db:seed. Not part of the default seed.
import { getPrisma } from "../src/core/db";
import { FALLBACK, seedFallback } from "../src/core/seed-fallback";

const db = getPrisma();
try {
  await seedFallback(db);
  console.log(`${FALLBACK.label.toUpperCase()}.`);
  console.log("  u_supporter (Sam) now has a Premium entitlement on p_snake2048, a published beta and stable release exist, and the free demo points at the stable build.");
  console.log("  No Sale was written: the dashboard shows no income from this. Say \"seeded, no real payment\" if you show it.");
} finally {
  await db.$disconnect();
}
