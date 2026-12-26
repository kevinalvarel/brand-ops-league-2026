import { describe, expect, it } from "vitest";

import {
  EMPTY_ONBOARDING_VALUES,
  onboardingSchema,
  onboardingStep1Schema,
  onboardingStep2Schema,
  onboardingStep3Schema,
  slugifyFactKey,
  SYNTHETIC_ONBOARDING_PRESET,
} from "../validations/onboarding";

describe("Onboarding validations & helpers", () => {
  it("accepts the complete synthetic onboarding preset", () => {
    const parsed = onboardingSchema.safeParse(SYNTHETIC_ONBOARDING_PRESET);
    expect(parsed.success).toBe(true);
  });

  it("rejects empty onboarding values", () => {
    const parsed = onboardingSchema.safeParse(EMPTY_ONBOARDING_VALUES);
    expect(parsed.success).toBe(false);
  });

  it("validates step 1 website URL scheme strictly", () => {
    const base = {
      name: "PT Logistik Andalan",
      industry: "logistik_distribusi" as const,
      companySize: "11-50" as const,
      location: "Jakarta",
      bio: "Layanan logistik B2B antar-kota untuk distributor manufaktur.",
    };

    expect(
      onboardingStep1Schema.safeParse({ ...base, websiteUrl: "" }).success
    ).toBe(true);
    expect(
      onboardingStep1Schema.safeParse({
        ...base,
        websiteUrl: "https://logistik.id",
      }).success
    ).toBe(true);
    expect(
      onboardingStep1Schema.safeParse({
        ...base,
        websiteUrl: "javascript:alert(1)",
      }).success
    ).toBe(false);
    expect(
      onboardingStep1Schema.safeParse({
        ...base,
        websiteUrl: "bukan-url",
      }).success
    ).toBe(false);
  });

  it("validates step 2 additional facts limits and required fields", () => {
    const valid = onboardingStep2Schema.safeParse({
      targetAudience: "Distributor FMCG skala menengah di Jawa",
      primaryProduct: "Pengiriman pallet antar-kota dengan SLA 24 jam.",
      pricingInfo: "",
      operationalHours: "",
      additionalFacts: [
        { category: "faq", key: "garansi_sla", value: "Tersedia asuransi 0,2%." },
      ],
    });
    expect(valid.success).toBe(true);

    const tooManyFacts = Array.from({ length: 6 }, (_, i) => ({
      category: "faq" as const,
      key: `fakta_${i}`,
      value: "Isi fakta yang cukup panjang",
    }));
    expect(
      onboardingStep2Schema.safeParse({
        targetAudience: "Distributor FMCG skala menengah di Jawa",
        primaryProduct: "Pengiriman pallet antar-kota dengan SLA 24 jam.",
        pricingInfo: "",
        operationalHours: "",
        additionalFacts: tooManyFacts,
      }).success
    ).toBe(false);
  });

  it("validates step 3 channels, hex colors, email, and phone", () => {
    const base = {
      toneOfVoice: "Lugas, berbasis data, ramah bisnis B2B.",
      primaryColor: "#171717",
      accentColor: "#b91c1c",
      primaryChannels: ["linkedin", "whatsapp"],
      businessEmail: "halo@perusahaan.id",
      businessPhone: "+628123456789",
    };

    expect(onboardingStep3Schema.safeParse(base).success).toBe(true);
    expect(
      onboardingStep3Schema.safeParse({ ...base, primaryChannels: [] }).success
    ).toBe(false);
    expect(
      onboardingStep3Schema.safeParse({ ...base, primaryColor: "merah" }).success
    ).toBe(false);
    expect(
      onboardingStep3Schema.safeParse({
        ...base,
        businessEmail: "bukan-email",
      }).success
    ).toBe(false);
    expect(
      onboardingStep3Schema.safeParse({ ...base, businessPhone: "123" }).success
    ).toBe(false);
  });

  it("normalizes fact keys safely with slugifyFactKey", () => {
    expect(slugifyFactKey(" Garansi SLA 24 Jam! ")).toBe("garansi_sla_24_jam");
    expect(slugifyFactKey("___")).toBe("fakta_perusahaan");
  });
});

