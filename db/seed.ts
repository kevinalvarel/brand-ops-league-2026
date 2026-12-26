import { eq } from "drizzle-orm";

import { hashPassword } from "../lib/auth/password";
import { closeDbPools, getDbTx } from "./index";
import { brands, users } from "./schema";
import { seedSyntheticBrand } from "./synthetic-seed";

async function main() {
  const email = (process.env.DEMO_USER_EMAIL ?? "demo@brandops.local")
    .trim()
    .toLowerCase();
  const password = process.env.DEMO_USER_PASSWORD ?? "BrandOpsDemo123!";
  const db = getDbTx();

  const existing = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing.length > 0) {
    const existingBrands = await db
      .select({ id: brands.id })
      .from(brands)
      .where(eq(brands.ownerUserId, existing[0].id));

    if (existingBrands.length > 0) {
      console.log(
        `Seed skipped: demo user ${email} already has ${existingBrands.length} brand(s).`
      );
      return;
    }

    await db.transaction(async (tx) => {
      await seedSyntheticBrand(tx, {
        ownerUserId: existing[0].id,
        isGuestDemo: true,
        onboardingCompleted: true,
      });
    });
    console.log(`Seeded synthetic brand for existing user ${email}.`);
    return;
  }

  const passwordHash = await hashPassword(password);

  await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        email,
        passwordHash,
        name: "Akun Demo BrandOps",
      })
      .returning({ id: users.id });

    await seedSyntheticBrand(tx, {
      ownerUserId: user.id,
      isGuestDemo: true,
      onboardingCompleted: true,
    });
  });

  console.log(`Seed completed: created demo user ${email} with NusaLogistik B2B.`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDbPools();
  });

