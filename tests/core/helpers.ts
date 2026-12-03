// Shared test setup: a clean, seeded database per test. Uses DATABASE_URL (the gate sets file:./test.db).
import { PrismaClient } from "@prisma/client";
import { resetDb, seedDemo } from "../../src/core/seed-data";

let client: PrismaClient | undefined;
export const testDb = (): PrismaClient => (client ??= new PrismaClient());

/** Delete every row, then seed the demo data. Call at the start of each test. */
export async function freshDb(): Promise<PrismaClient> {
  const db = testDb();
  await resetDb(db);
  await seedDemo(db);
  return db;
}
export async function closeDb(): Promise<void> {
  await client?.$disconnect();
  client = undefined;
}
