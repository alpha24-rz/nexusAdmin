import { closeDatabase, getDatabaseDriver, getDb } from "@/db/index";
import { resetDatabase } from "@/db/seed";

async function main() {
  const shouldReset = process.argv.includes("--reset");
  if (shouldReset) {
    await resetDatabase();
    console.log(`[db] Reset and seeded NexusAdmin database (${getDatabaseDriver()}).`);
  } else {
    await getDb();
    console.log(`[db] Migrated and ensured seed data (${getDatabaseDriver()}).`);
  }
  await closeDatabase();
}

main().catch((err) => {
  console.error("[db] Seeding failed:", err);
  process.exit(1);
});

