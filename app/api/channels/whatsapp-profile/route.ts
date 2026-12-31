import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb } from "@/db";
import { brandFacts } from "@/db/schema";
import type { AccessibleBrand } from "@/lib/auth/types";
import { buildWhatsappProfile } from "@/lib/brand-hub/consistency";
import { getMessagingCredential } from "@/lib/messaging/delivery";
import {
  getWhatsappProfile,
  updateWhatsappProfile,
} from "@/lib/messaging/providers";
import { ApiController } from "@/lib/server/api-handler";
import { BadGatewayError, ConflictError } from "@/lib/server/errors";
import { defaultExecutionTracer } from "@/lib/server/execution-tracer";

// The proposal is rebuilt from Brand Hub on the server; the browser only confirms it.
async function load(brand: AccessibleBrand, isGuest: boolean) {
  const facts = await getDb()
    .select({ category: brandFacts.category, value: brandFacts.value })
    .from(brandFacts)
    .where(eq(brandFacts.brandId, brand.id))
    .orderBy(asc(brandFacts.category));
  return {
    proposed: buildWhatsappProfile(brand, facts),
    credential: isGuest
      ? null
      : await getMessagingCredential(brand.id, "whatsapp"),
  };
}

export async function GET() {
  return ApiController.handle(async () => {
    const { session, brand } = await ApiController.requireActiveBrand();
    const { proposed, credential } = await load(brand, session.isGuest);
    if (!credential) {
      return NextResponse.json({
        connected: false,
        guest: session.isGuest,
        proposed,
        current: null,
        error: null,
      });
    }
    const current = await getWhatsappProfile({
      phoneNumberId: credential.externalId,
      accessToken: credential.token,
    });
    return NextResponse.json({
      connected: true,
      guest: false,
      proposed,
      current: current.ok ? current.profile : null,
      error: current.ok ? null : current.error,
    });
  });
}

export async function POST() {
  return ApiController.handle(async () => {
    const { session, brand } = await ApiController.requireActiveBrand({
      brandRateLimit: {
        keyPrefix: "whatsapp-profile",
        limit: 3,
        windowMs: 10 * 60 * 1000,
        message: "Batas pembaruan profil tercapai. Tunggu beberapa menit.",
      },
    });
    if (brand.automationPaused) {
      throw new ConflictError(
        "Tombol Krisis aktif. Pembaruan profil ditahan sampai Tombol Krisis dinonaktifkan.",
      );
    }
    const startedAtMs = Date.now();
    const { proposed, credential } = await load(brand, session.isGuest);
    if (!credential) {
      throw new ConflictError(
        "Sambungkan WhatsApp Cloud API di Pengaturan sebelum memperbarui profil.",
      );
    }
    const target = {
      phoneNumberId: credential.externalId,
      accessToken: credential.token,
    };
    const result = await updateWhatsappProfile({ ...target, profile: proposed });
    await defaultExecutionTracer.record({
      brandId: brand.id,
      runPrefix: "profile",
      toolName: "update_channel_profile",
      inputJson: { channel: "whatsapp" },
      outputJson: { ok: result.ok, error: result.error ?? null },
      startedAtMs,
    });
    if (!result.ok) {
      throw new BadGatewayError(
        result.error ?? "Profil WhatsApp gagal diperbarui.",
      );
    }
    const current = await getWhatsappProfile(target);
    return NextResponse.json({
      connected: true,
      guest: false,
      proposed,
      current: current.ok ? current.profile : null,
      error: current.ok ? null : current.error,
    });
  });
}
