import { existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { neon, neonConfig, Pool as NeonPool } from "@neondatabase/serverless";
import { eq } from "drizzle-orm";
import { drizzle as drizzleNeonHttp } from "drizzle-orm/neon-http";
import { drizzle as drizzleNeonServerless } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool as PgPool } from "pg";
import ws from "ws";

import { hashPassword } from "../lib/auth/password";
import * as schema from "./schema";
import { seedSyntheticBrand } from "./synthetic-seed";

const nodeRequire = createRequire(import.meta.url);

type DriverMode = "neon" | "pg" | "pglite";

function isUnconfiguredDatabaseUrl(url: string | undefined): boolean {
  const trimmed = url?.trim() ?? "";
  return !trimmed || trimmed.includes("ep-xxx");
}

function resolveDriverMode(connectionString: string | undefined): DriverMode {
  const explicit = process.env.DB_DRIVER?.toLowerCase();
  if (explicit === "neon" || explicit === "pg" || explicit === "pglite") {
    return explicit;
  }
  if (isUnconfiguredDatabaseUrl(connectionString)) {
    return "pglite";
  }
  return connectionString!.includes(".neon.tech") ? "neon" : "pg";
}

function getRequiredDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url || isUnconfiguredDatabaseUrl(url)) {
    throw new Error(
      "DATABASE_URL is not configured. Copy .env.example to .env and set DATABASE_URL."
    );
  }
  return url;
}

// Use the node-postgres Drizzle instance type as the shared structural contract
// so callers remain driver-agnostic across Neon, local pg, and embedded PGlite.
export type AppDatabase = ReturnType<typeof drizzlePg<typeof schema>>;
export type AppTransaction = Parameters<Parameters<AppDatabase["transaction"]>[0]>[0];

interface GlobalDbCache {
  pgPool?: PgPool;
  neonPool?: NeonPool;
  pglite?: PGlite;
  pgliteReadyPromise?: Promise<void>;
  db?: AppDatabase;
  dbTx?: AppDatabase;
  mode?: DriverMode;
}

const globalForDb = globalThis as unknown as { __brandopsDb?: GlobalDbCache };
const cache = globalForDb.__brandopsDb ?? {};
globalForDb.__brandopsDb = cache;

async function ensurePgliteInitialized(rawClient: PGlite): Promise<void> {
  const { drizzle: drizzlePglite } = nodeRequire(
    "drizzle-orm/pglite"
  ) as typeof import("drizzle-orm/pglite");
  const { migrate: migratePglite } = nodeRequire(
    "drizzle-orm/pglite/migrator"
  ) as typeof import("drizzle-orm/pglite/migrator");

  await rawClient.waitReady;

  const tableCheck = await rawClient.query<{ tbl: string | null }>(
    "SELECT to_regclass('public.users') AS tbl"
  );

  if (!tableCheck.rows[0]?.tbl) {
    const migrationsFolder = path.join(process.cwd(), "db", "migrations");
    if (!existsSync(migrationsFolder)) {
      throw new Error(`Migrations folder not found at ${migrationsFolder}`);
    }
    const migrationDb = drizzlePglite(rawClient, { schema });
    await migratePglite(migrationDb, { migrationsFolder });
  }

  if (process.env.PGLITE_AUTO_SEED === "false") {
    return;
  }

  const existingUsers = await rawClient.query<{ id: string }>(
    "SELECT id FROM users LIMIT 1"
  );
  if (existingUsers.rows.length > 0) {
    return;
  }

  const seedDb = drizzlePglite(rawClient, { schema }) as unknown as AppDatabase;
  const email = (process.env.DEMO_USER_EMAIL ?? "demo@brandops.local")
    .trim()
    .toLowerCase();
  const password = process.env.DEMO_USER_PASSWORD ?? "BrandOpsDemo123!";
  const passwordHash = await hashPassword(password);

  await seedDb.transaction(async (tx) => {
    const [createdUser] = await tx
      .insert(schema.users)
      .values({
        email,
        passwordHash,
        name: "Akun Demo BrandOps",
      })
      .onConflictDoNothing({ target: schema.users.email })
      .returning({ id: schema.users.id });

    const userId =
      createdUser?.id ??
      (
        await tx
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(eq(schema.users.email, email))
          .limit(1)
      )[0]?.id;

    if (!userId) {
      return;
    }

    await seedSyntheticBrand(tx, {
      ownerUserId: userId,
      isGuestDemo: true,
      onboardingCompleted: true,
    });
  });
}

function createPgliteClients(): { db: AppDatabase; dbTx: AppDatabase } {
  if (process.env.VERCEL === "1") {
    // Vercel serverless filesystem is ephemeral; require an external Postgres DB there.
    getRequiredDatabaseUrl();
  }

  const { PGlite } = nodeRequire(
    "@electric-sql/pglite"
  ) as typeof import("@electric-sql/pglite");
  const { drizzle: drizzlePglite } = nodeRequire(
    "drizzle-orm/pglite"
  ) as typeof import("drizzle-orm/pglite");

  const dataDir =
    process.env.PGLITE_DATA_DIR?.trim() ||
    path.join(process.cwd(), ".brandops", "pglite");

  if (!dataDir.startsWith("memory://") && !dataDir.startsWith("idb://")) {
    mkdirSync(dataDir, { recursive: true });
  }

  const rawClient = cache.pglite ?? new PGlite(dataDir);
  cache.pglite = rawClient;

  const ensureReady = (): Promise<void> => {
    if (!cache.pgliteReadyPromise) {
      cache.pgliteReadyPromise = ensurePgliteInitialized(rawClient).catch(
        (err) => {
          cache.pgliteReadyPromise = undefined;
          throw err;
        }
      );
    }
    return cache.pgliteReadyPromise;
  };

  // shortcut: embedded PGlite initializes migrations lazily on first SQL call so getDb() stays synchronous; replace with external Postgres via DATABASE_URL in production.
  const wrappedClient = new Proxy(rawClient, {
    get(target, prop, receiver) {
      if (prop === "query" || prop === "exec" || prop === "transaction") {
        const original = Reflect.get(target, prop, target) as (
          ...args: unknown[]
        ) => Promise<unknown>;
        return async (...args: unknown[]) => {
          await ensureReady();
          return original.apply(target, args);
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });

  const pgliteDb = drizzlePglite(wrappedClient, {
    schema,
  }) as unknown as AppDatabase;

  return { db: pgliteDb, dbTx: pgliteDb };
}

function initClients(): { db: AppDatabase; dbTx: AppDatabase } {
  const rawUrl = process.env.DATABASE_URL;
  const mode = resolveDriverMode(rawUrl);

  if (cache.db && cache.dbTx && cache.mode === mode) {
    return { db: cache.db, dbTx: cache.dbTx };
  }

  cache.mode = mode;

  if (mode === "pglite") {
    const clients = createPgliteClients();
    cache.db = clients.db;
    cache.dbTx = clients.dbTx;
    return clients;
  }

  const connectionString = getRequiredDatabaseUrl();

  if (mode === "neon") {
    neonConfig.webSocketConstructor = ws;
    const sql = neon(connectionString);
    const httpClient = drizzleNeonHttp(sql, { schema }) as unknown as AppDatabase;

    const neonPool = cache.neonPool ?? new NeonPool({ connectionString });
    cache.neonPool = neonPool;
    const wsClient = drizzleNeonServerless(neonPool, {
      schema,
    }) as unknown as AppDatabase;

    cache.db = httpClient;
    cache.dbTx = wsClient;
    return { db: httpClient, dbTx: wsClient };
  }

  const pgPool = cache.pgPool ?? new PgPool({ connectionString, max: 10 });
  cache.pgPool = pgPool;
  const pgClient = drizzlePg(pgPool, { schema });

  cache.db = pgClient;
  cache.dbTx = pgClient;
  return { db: pgClient, dbTx: pgClient };
}

export function getDb(): AppDatabase {
  return initClients().db;
}

export function getDbTx(): AppDatabase {
  return initClients().dbTx;
}

export async function closeDbPools(): Promise<void> {
  if (cache.pgPool) {
    await cache.pgPool.end();
    cache.pgPool = undefined;
  }
  if (cache.neonPool) {
    await cache.neonPool.end();
    cache.neonPool = undefined;
  }
  if (cache.pglite) {
    await cache.pglite.close();
    cache.pglite = undefined;
    cache.pgliteReadyPromise = undefined;
  }
  cache.db = undefined;
  cache.dbTx = undefined;
  cache.mode = undefined;
}
