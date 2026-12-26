import { NextResponse } from "next/server";

import { createGuestSession } from "@/lib/auth/session";

export async function POST() {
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

