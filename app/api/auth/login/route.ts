import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb } from "@/db";
import { brands, users } from "@/db/schema";
import {
  hashPassword,
  needsPasswordRehash,
  verifyPassword,
} from "@/lib/auth/password";
import { createUserSession } from "@/lib/auth/session";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validations/auth";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rate = await checkRateLimit({
    key: `auth:login:${ip}`,
    limit: 15,
    windowMs: 15 * 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(
      rate,
      "Terlalu banyak percobaan masuk. Coba lagi nanti.",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 },
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi gagal.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const { email, password } = parsed.data;
  const db = getDb();

  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user) {
    return NextResponse.json(
      { error: "Email atau password tidak sesuai." },
      { status: 401 },
    );
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return NextResponse.json(
      { error: "Email atau password tidak sesuai." },
      { status: 401 },
    );
  }

  // Transparently upgrade legacy scrypt or lower-cost bcrypt hashes on login.
  if (needsPasswordRehash(user.passwordHash)) {
    try {
      const upgradedHash = await hashPassword(password);
      await db
        .update(users)
        .set({ passwordHash: upgradedHash, updatedAt: new Date() })
        .where(eq(users.id, user.id));
    } catch (error) {
      console.error("Gagal memperbarui hash password ke bcrypt:", error);
    }
  }

  const [firstBrand] = await db
    .select({
      id: brands.id,
      onboardingCompletedAt: brands.onboardingCompletedAt,
    })
    .from(brands)
    .where(eq(brands.ownerUserId, user.id))
    .orderBy(asc(brands.createdAt))
    .limit(1);

  await createUserSession(user.id, firstBrand?.id ?? null);

  return NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email },
    activeBrandId: firstBrand?.id ?? null,
    requiresOnboarding: !firstBrand?.onboardingCompletedAt,
  });
}
