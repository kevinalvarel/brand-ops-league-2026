import { neon, neonConfig, Pool as NeonPool } from "@neondatabase/serverless";
import { drizzle as drizzleNeonHttp } from "drizzle-orm/neon-http";
import { drizzle as drizzleNeonServerless } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { Pool as PgPool } from "pg";
import ws from "ws";

import * as schema from "./schema";

type DriverMode = "neon" | "pg";

function resolveDriverMode(connectionString: string): DriverMode {
  const explicit = process.env.DB_DRIVER?.toLowerCase();
  if (explicit === "neon" || explicit === "pg") {
    return explicit;
  }
  return connectionString.includes(".neon.tech") ? "neon" : "pg";
}

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not configured. Copy .env.example to .env.local and set DATABASE_URL."
    );
  }
  return url;
}

// Use the node-postgres Drizzle instance type as the shared structural contract
// so callers remain driver-agnostic across Neon and local Docker PostgreSQL.
export type AppDatabase = ReturnType<typeof drizzlePg<typeof schema>>;
export type AppTransaction = Parameters<Parameters<AppDatabase["transaction"]>[0]>[0];

interface GlobalDbCache {
  pgPool?: PgPool;
  neonPool?: NeonPool;
  db?: AppDatabase;
  dbTx?: AppDatabase;
}

const globalForDb = globalThis as unknown as { __brandopsDb?: GlobalDbCache };
const cache = globalForDb.__brandopsDb ?? {};
globalForDb.__brandopsDb = cache;

function initClients(): { db: AppDatabase; dbTx: AppDatabase } {
  if (cache.db && cache.dbTx) {
    return { db: cache.db, dbTx: cache.dbTx };
  }

  const connectionString = getDatabaseUrl();
  const mode = resolveDriverMode(connectionString);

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
  cache.db = undefined;
  cache.dbTx = undefined;
}

