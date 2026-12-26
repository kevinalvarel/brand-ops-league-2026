import { describe, expect, it } from "vitest";

import {
  buildPublishIdempotencyKey,
  createDealSchema,
  formatRupiahId,
  publishDraftSchema,
} from "../validations/publisher-analytics";

describe("Publisher & Analytics validations & helpers", () => {
  const validUuid = "550e8400-e29b-41d4-a716-446655440000";

  it("validates publishDraftSchema and deterministic idempotency key", () => {
    expect(
      publishDraftSchema.safeParse({
        draftId: validUuid,
        mode: "now",
      }).success
    ).toBe(true);

    expect(
      publishDraftSchema.safeParse({
        draftId: "not-a-uuid",
        mode: "schedule",
      }).success
    ).toBe(false);

    expect(buildPublishIdempotencyKey(validUuid)).toBe(`publish:${validUuid}`);
  });

  it("validates createDealSchema and formats IDR currency", () => {
    expect(
      createDealSchema.safeParse({
        leadId: validUuid,
        title: "Kontrak kargo pallet tahunan",
        valueAmount: "25000000",
        status: "open",
      }).success
    ).toBe(true);

    expect(
      createDealSchema.safeParse({
        leadId: validUuid,
        title: "Kontrak gagal",
        valueAmount: "-100",
        status: "open",
      }).success
    ).toBe(false);

    expect(formatRupiahId("25000000")).toContain("25.000.000");
    expect(formatRupiahId(null)).toBe("Belum diisi");
  });
});

