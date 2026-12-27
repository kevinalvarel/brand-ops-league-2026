import "dotenv/config";
import { eq, or } from "drizzle-orm";

import { hashPassword } from "../lib/auth/password";
import { closeDbPools, getDbTx } from "./index";
import { brands, sessions, users } from "./schema";
import { seedSyntheticBrand } from "./synthetic-seed";

async function main() {
  const isReset = process.argv.includes("--reset");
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

  if (isReset) {
    const passwordHash = await hashPassword(password);
    let userId = existing[0]?.id;

    await db.transaction(async (tx) => {
      // Remove stale guest demo sessions & orphaned demo brands so judges start from a pristine state.
      await tx.delete(sessions).where(eq(sessions.isGuest, true));
      await tx
        .delete(brands)
        .where(
          userId
            ? or(eq(brands.isGuestDemo, true), eq(brands.ownerUserId, userId))
            : eq(brands.isGuestDemo, true),
        );

      if (userId) {
        await tx
          .update(users)
          .set({
            passwordHash,
            name: "Akun Demo BrandOps",
            updatedAt: new Date(),
          })
          .where(eq(users.id, userId));
      } else {
        const [createdUser] = await tx
          .insert(users)
          .values({
            email,
            passwordHash,
            name: "Akun Demo BrandOps",
          })
          .returning({ id: users.id });
        userId = createdUser.id;
      }

      const { brandId } = await seedSyntheticBrand(tx, {
        ownerUserId: userId,
        isGuestDemo: true,
        onboardingCompleted: true,
      });

      await tx
        .update(sessions)
        .set({ activeBrandId: brandId })
        .where(eq(sessions.userId, userId));
    });

    console.log(
      `Seed reset completed: cleaned stale guest demo data and restored pristine NusaLogistik B2B for ${email}.`,
    );
    return;
  }

  if (existing.length > 0) {
    const existingBrands = await db
      .select({ id: brands.id })
      .from(brands)
      .where(eq(brands.ownerUserId, existing[0].id));

    if (existingBrands.length > 0) {
      console.log(
        `Seed skipped: demo user ${email} already has ${existingBrands.length} brand(s). Run with --reset to restore pristine judge data.`,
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

  console.log(
    `Seed completed: created demo user ${email} with NusaLogistik B2B.`,
  );
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDbPools();
  });
