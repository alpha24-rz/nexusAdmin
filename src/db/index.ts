import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import {
  drizzle as drizzleNodePg,
  type NodePgDatabase,
} from "drizzle-orm/node-postgres";
import { migrate as migrateNodePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { Pool } from "pg";
import * as schema from "@/db/schema";

export type NexusDb = NodePgDatabase<typeof schema>;
export type NexusTx = Parameters<Parameters<NexusDb["transaction"]>[0]>[0];
export type NexusDbOrTx = NexusDb | NexusTx;
export type DatabaseDriver = "postgresql" | "pglite-local" | "pglite-memory";

interface DbRuntime {
  db: NexusDb;
  driver: DatabaseDriver;
  pool?: Pool;
  pglite?: PGlite;
  readyPromise?: Promise<void>;
}

declare global {
  var __nexusDbRuntime: DbRuntime | undefined;
}

function resolveDatabaseDriver(): {
  driver: DatabaseDriver;
  connectionString?: string;
  pgliteDir?: string;
} {
  const url = process.env.DATABASE_URL?.trim();
  if (url && url !== "pglite" && url !== "memory") {
    return { driver: "postgresql", connectionString: url };
  }
  if (
    process.env.VITEST ||
    process.env.NODE_ENV === "test" ||
    url === "memory" ||
    process.env.VERCEL === "1" ||
    Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
  ) {
    return { driver: "pglite-memory" };
  }
  const customDir = process.env.NEXUS_PGLITE_DIR?.trim();
  const pgliteDir = customDir
    ? path.resolve(/*turbopackIgnore: true*/ process.cwd(), customDir)
    : path.join(/*turbopackIgnore: true*/ process.cwd(), ".data", "pgdata");
  return { driver: "pglite-local", pgliteDir };
}

function getMigrationsFolder(): string {
  return path.join(/*turbopackIgnore: true*/ process.cwd(), "drizzle");
}

function getOrCreateRuntime(): DbRuntime {
  if (globalThis.__nexusDbRuntime) {
    return globalThis.__nexusDbRuntime;
  }

  const target = resolveDatabaseDriver();

  if (target.driver === "postgresql" && target.connectionString) {
    const pool = new Pool({
      connectionString: target.connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
    const db = drizzleNodePg(pool, { schema });
    globalThis.__nexusDbRuntime = { db, driver: "postgresql", pool };
    return globalThis.__nexusDbRuntime;
  }

  if (target.driver === "pglite-local" && target.pgliteDir) {
    try {
      if (!fs.existsSync(/*turbopackIgnore: true*/ target.pgliteDir)) {
        fs.mkdirSync(/*turbopackIgnore: true*/ target.pgliteDir, { recursive: true });
      }
      const pglite = new PGlite(target.pgliteDir);
      const db = drizzlePglite(pglite, { schema }) as unknown as NexusDb;
      globalThis.__nexusDbRuntime = { db, driver: "pglite-local", pglite };
      return globalThis.__nexusDbRuntime;
    } catch {
      // Read-only filesystem fallback (e.g. serverless without DATABASE_URL)
      const pglite = new PGlite();
      const db = drizzlePglite(pglite, { schema }) as unknown as NexusDb;
      globalThis.__nexusDbRuntime = { db, driver: "pglite-memory", pglite };
      return globalThis.__nexusDbRuntime;
    }
  }

  const pglite = new PGlite();
  const db = drizzlePglite(pglite, { schema }) as unknown as NexusDb;
  globalThis.__nexusDbRuntime = { db, driver: "pglite-memory", pglite };
  return globalThis.__nexusDbRuntime;
}

export async function runMigrations(): Promise<void> {
  const runtime = getOrCreateRuntime();
  const migrationsFolder = getMigrationsFolder();

  if (runtime.driver === "postgresql") {
    await migrateNodePg(runtime.db, { migrationsFolder });
  } else if (runtime.pglite) {
    await runtime.pglite.waitReady;
    const pgLiteDb = drizzlePglite(runtime.pglite, { schema });
    await migratePglite(pgLiteDb, { migrationsFolder });
  }
}

export async function getDb(): Promise<NexusDb> {
  const runtime = getOrCreateRuntime();
  if (!runtime.readyPromise) {
    runtime.readyPromise = (async () => {
      await runMigrations();
      const { seedDatabaseIfEmpty } = await import("@/db/seed");
      await seedDatabaseIfEmpty(runtime.db);
    })().catch((err) => {
      runtime.readyPromise = undefined;
      throw err;
    });
  }
  await runtime.readyPromise;
  return runtime.db;
}

export function getDatabaseDriver(): DatabaseDriver {
  return getOrCreateRuntime().driver;
}

export async function checkDatabaseHealth(): Promise<{
  driver: DatabaseDriver;
  connected: boolean;
  latencyMs: number;
}> {
  const start = Date.now();
  const db = await getDb();
  await db.execute(sql`SELECT 1`);
  return {
    driver: getDatabaseDriver(),
    connected: true,
    latencyMs: Date.now() - start,
  };
}

export async function closeDatabase(): Promise<void> {
  const runtime = globalThis.__nexusDbRuntime;
  if (!runtime) return;
  if (runtime.pool) {
    await runtime.pool.end();
  }
  if (runtime.pglite) {
    await runtime.pglite.close();
  }
  globalThis.__nexusDbRuntime = undefined;
}

