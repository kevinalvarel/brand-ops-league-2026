import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { brands } from "@/db/schema";
import { setActiveBrand } from "@/lib/auth/session";
import { ApiController } from "@/lib/server/api-handler";
import { ConflictError, UnauthorizedError } from "@/lib/server/errors";
import { createBrandSchema, MAX_BRANDS_PER_OWNER } from "@/lib/validations/brand";

export async function POST(request: Request) {
  return ApiController.handle(async () => {
    const session = await ApiController.requireSession();
    const input = ApiController.validate(
      createBrandSchema,
      await ApiController.parseJsonBody(request),
      "Nama brand tidak valid.",
    );
    const owner = session.isGuest
      ? { guestSessionId: session.sessionId }
      : session.user
        ? { ownerUserId: session.user.id }
        : null;
    if (!owner) {
      throw new UnauthorizedError("Belum masuk.");
    }

    const db = getDbTx();
    const owned = await db
      .select({ id: brands.id })
      .from(brands)
      .where(
        session.isGuest
          ? eq(brands.guestSessionId, session.sessionId)
          : eq(brands.ownerUserId, session.user!.id),
      );
    if (owned.length >= MAX_BRANDS_PER_OWNER) {
      throw new ConflictError(
        `Satu akun maksimal mengelola ${MAX_BRANDS_PER_OWNER} brand.`,
      );
    }

    const [created] = await db
      .insert(brands)
      // Marked complete so an unfinished profile never traps the user in onboarding.
      .values({ ...owner, name: input.name, onboardingCompletedAt: new Date() })
      .returning({ id: brands.id });
    await setActiveBrand(session.sessionId, created.id);

    return NextResponse.json({ brandId: created.id }, { status: 201 });
  });
}
