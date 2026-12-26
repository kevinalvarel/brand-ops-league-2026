import { describe, expect, it } from "vitest";

import {
  computeOverallClaimStatus,
  createDraftSchema,
  extractClaimChecks,
  highlightCaptionSegments,
  type StudioFactRef,
} from "../validations/content";

const FACTS: StudioFactRef[] = [
  {
    id: "fact-price",
    category: "harga",
    key: "paket_kargo_reguler",
    value: "Rp 4.200/kg untuk pengiriman pallet minimal 250 kg rute Jawa.",
    version: 1,
    sourceUrl: "https://contoh.nusalogistik.invalid/tarif",
  },
  {
    id: "fact-sla",
    category: "layanan",
    key: "sla_pengiriman_jawa",
    value: "Estimasi tiba 24 sampai 48 jam kerja.",
    version: 1,
    sourceUrl: "https://contoh.nusalogistik.invalid/sla",
  },
];

describe("Content Studio validations & claim checker", () => {
  it("validates createDraftSchema constraints", () => {
    expect(
      createDraftSchema.safeParse({
        channel: "linkedin",
        caption: "Tarif pengiriman pallet mulai Rp 4.200/kg rute Jawa.",
        scheduledAt: "",
        campaignId: "",
      }).success
    ).toBe(true);

    expect(
      createDraftSchema.safeParse({
        channel: "linkedin",
        caption: "pendek",
      }).success
    ).toBe(false);
  });

  it("extracts grounded and unverified quantitative claims against brand_facts", () => {
    const grounded = extractClaimChecks(
      "Kirim pallet mulai Rp 4.200/kg dengan minimal 250 kg.",
      FACTS
    );
    expect(grounded.length).toBeGreaterThanOrEqual(2);
    expect(grounded.every((c) => c.status === "bersumber")).toBe(true);

    const unverified = extractClaimChecks(
      "Diskon spesial 50% untuk pengiriman hari ini.",
      FACTS
    );
    expect(unverified.some((c) => c.status === "tanpa_sumber")).toBe(true);
    expect(computeOverallClaimStatus(unverified)).toBe("tanpa_sumber");
  });

  it("computes overall claim status with priority tanpa_sumber > kedaluwarsa > bersumber", () => {
    expect(computeOverallClaimStatus([])).toBe("bersumber");
    expect(
      computeOverallClaimStatus([
        { status: "bersumber" },
        { status: "kedaluwarsa" },
      ])
    ).toBe("kedaluwarsa");
    expect(
      computeOverallClaimStatus([
        { status: "bersumber" },
        { status: "kedaluwarsa" },
        { status: "tanpa_sumber" },
      ])
    ).toBe("tanpa_sumber");
  });

  it("splits captions safely into inline highlight segments without overlap", () => {
    const segments = highlightCaptionSegments(
      "Tarif mulai Rp 4.200/kg dengan estimasi 48 jam kerja.",
      [
        {
          id: "l1",
          claimText: "Rp 4.200/kg",
          status: "bersumber",
          factId: "fact-price",
          factKey: "paket_kargo_reguler",
          factVersionUsed: 1,
          currentVersion: 1,
        },
        {
          id: "l2",
          claimText: "48 jam",
          status: "kedaluwarsa",
          factId: "fact-sla",
          factKey: "sla_pengiriman_jawa",
          factVersionUsed: 1,
          currentVersion: 2,
        },
      ]
    );

    const highlighted = segments.filter((s) => s.link !== null);
    expect(highlighted).toHaveLength(2);
    expect(highlighted[0]?.text).toBe("Rp 4.200/kg");
    expect(highlighted[1]?.text).toBe("48 jam");
    expect(segments.map((s) => s.text).join("")).toBe(
      "Tarif mulai Rp 4.200/kg dengan estimasi 48 jam kerja."
    );
  });
});

