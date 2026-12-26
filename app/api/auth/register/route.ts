import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { brands, users } from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import { createUserSession } from "@/lib/auth/session";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { registerSchema } from "@/lib/validations/auth";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rate = await checkRateLimit({
    key: `auth:register:${ip}`,
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(
      rate,
      "Terlalu banyak percobaan pendaftaran. Coba lagi nanti."
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi gagal.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { name, email, password } = parsed.data;
  const db = getDbTx();

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing.length > 0) {
    return NextResponse.json(
      { error: "Email sudah terdaftar. Silakan masuk dengan akun Anda." },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(password);

  const created = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({ name, email, passwordHash })
      .returning({ id: users.id, name: users.name, email: users.email });

    const [brand] = await tx
      .insert(brands)
      .values({
        ownerUserId: user.id,
        name: `Perusahaan ${name}`,
        bio: null,
        automationPaused: false,
        isGuestDemo: false,
        onboardingCompletedAt: null,
      })
      .returning({ id: brands.id });

    return { user, brandId: brand.id };
  });

  await createUserSession(created.user.id, created.brandId);

  return NextResponse.json(
    {
      user: created.user,
      activeBrandId: created.brandId,
      requiresOnboarding: true,
    },
    { status: 201 }
  );
}

