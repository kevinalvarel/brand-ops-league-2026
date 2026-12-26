import { describe, expect, it } from "vitest";

import {
  buildDeterministicCampaignPlan,
  campaignBriefSchema,
  normalizeCampaignPlanJson,
} from "../validations/campaigns";

describe("Campaigns validations & deterministic planner", () => {
  it("validates campaignBriefSchema", () => {
    expect(
      campaignBriefSchema.safeParse({
        prompt: "Cari distributor FMCG di Jawa dan siapkan kampanye dua minggu.",
        durationDays: "14",
        targetIndustry: "Distributor FMCG",
        channels: ["linkedin", "whatsapp"],
      }).success
    ).toBe(true);

    expect(
      campaignBriefSchema.safeParse({
        prompt: "pendek",
        durationDays: "14",
        targetIndustry: "FMCG",
        channels: [],
      }).success
    ).toBe(false);
  });

  it("builds a grounded campaign plan referencing brand facts", () => {
    const plan = buildDeterministicCampaignPlan(
      {
        prompt: "Siapkan kampanye efisiensi pengiriman kargo 14 hari.",
        durationDays: "14",
        targetIndustry: "Distributor FMCG B2B",
        channels: ["linkedin", "instagram"],
      },
      {
        name: "NusaLogistik B2B",
        targetAudience: "Manajer pengadaan FMCG koridor Jawa",
      },
      [
        {
          id: "f1",
          category: "layanan",
          key: "layanan_utama",
          value: "Pengiriman pallet antar-kota SLA 24 sampai 48 jam kerja.",
          version: 1,
        },
        {
          id: "f2",
          category: "harga",
          key: "tarif_reguler",
          value: "Rp 4.200/kg minimal 250 kg rute Jawa.",
          version: 1,
        },
      ]
    );

    expect(plan.durationDays).toBe(14);
    expect(plan.steps).toHaveLength(4);
    expect(plan.contentOutline).toHaveLength(2);
    expect(plan.citedFactIds).toEqual(["f1", "f2"]);
    expect(plan.contentOutline[1]?.caption).toContain("Rp 4.200/kg");
  });

  it("normalizes legacy seeded planJson safely", () => {
    const normalized = normalizeCampaignPlanJson({
      durationDays: 14,
      targetIndustry: "Distributor FMCG B2B",
      steps: ["Langkah 1", "Langkah 2"],
    });

    expect(normalized.durationDays).toBe(14);
    expect(normalized.steps).toEqual(["Langkah 1", "Langkah 2"]);
    expect(normalized.contentOutline).toEqual([]);
    expect(normalized.plannerMode).toBe("demo_rule_based");
  });
});

