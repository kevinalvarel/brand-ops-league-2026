import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { brands } from "@/db/schema";
import { ApiController } from "@/lib/server/api-handler";
import { NotFoundError } from "@/lib/server/errors";
import { channelProfileSchema } from "@/lib/validations/brand";

/** Stores what a platform profile currently says, so it can be compared with Brand Hub. */
export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return ApiController.handle(async () => {
    const { id } = await context.params;
    ApiController.validateUuid(id, "ID brand tidak valid.");
    const { channel, ...profile } = ApiController.validate(
      channelProfileSchema,
      await ApiController.parseJsonBody(request),
      "Data profil kanal tidak valid.",
    );
    await ApiController.requireBrandAccess(id);

    const db = getDbTx();
    const [brand] = await db
      .select({ channelProfiles: brands.channelProfiles })
      .from(brands)
      .where(eq(brands.id, id))
      .limit(1);
    if (!brand) {
      throw new NotFoundError("Brand tidak ditemukan.");
    }

    const channelProfiles = {
      ...brand.channelProfiles,
      [channel]: { ...profile, updatedAt: new Date().toISOString() },
    };
    await db
      .update(brands)
      .set({ channelProfiles, updatedAt: new Date() })
      .where(eq(brands.id, id));

    return NextResponse.json({ channelProfiles });
  });
}
