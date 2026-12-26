import { NextResponse } from "next/server";

import { createGuestSession } from "@/lib/auth/session";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/rate-limit";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rate = await checkRateLimit({
    key: `auth:guest:${ip}`,
    limit: 15,
    windowMs: 15 * 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(
      rate,
      "Batas pembuatan sesi tamu tercapai. Silakan tunggu beberapa menit."
    );
  }

  try {
    const result = await createGuestSession();
    return NextResponse.json(
      {
        isGuest: true,
        activeBrandId: result.brandId,
        expiresAt: result.expiresAt.toISOString(),
        requiresOnboarding: true,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to create guest session:", error);
    return NextResponse.json(
      { error: "Gagal menyiapkan sesi tamu. Pastikan database aktif." },
      { status: 500 }
    );
  }
}

