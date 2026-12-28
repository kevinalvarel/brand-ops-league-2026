import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { closeDbPools, getDb, getDbTx } from "../../db";
import { brands, users } from "../../db/schema";

describe("Embedded PGlite fallback (zero-config local DB)", () => {
  const prevDbUrl = process.env.DATABASE_URL;
  const prevDriver = process.env.DB_DRIVER;
  const prevDataDir = process.env.PGLITE_DATA_DIR;
  const prevOauthKey = process.env.OAUTH_ENCRYPTION_KEY;

  afterAll(async () => {
    await closeDbPools();
    process.env.DATABASE_URL = prevDbUrl;
    process.env.DB_DRIVER = prevDriver;
    process.env.PGLITE_DATA_DIR = prevDataDir;
    process.env.OAUTH_ENCRYPTION_KEY = prevOauthKey;
  });

  it("auto-migrates and auto-seeds demo brand without DATABASE_URL or OAUTH_ENCRYPTION_KEY", async () => {
    await closeDbPools();
    delete process.env.DATABASE_URL;
    delete process.env.DB_DRIVER;
    delete process.env.OAUTH_ENCRYPTION_KEY;
    process.env.PGLITE_DATA_DIR = "memory://";

    const db = getDb();
    const demoUsers = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.email, "demo@brandops.local"));

    expect(demoUsers).toHaveLength(1);

    const demoBrands = await getDbTx().transaction(async (tx) =>
      tx
        .select({ name: brands.name })
        .from(brands)
        .where(eq(brands.ownerUserId, demoUsers[0].id))
    );

    expect(demoBrands).toHaveLength(1);
    expect(demoBrands[0].name).toBe("NusaLogistik B2B");
  });
});
