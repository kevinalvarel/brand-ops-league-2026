import { describe, expect, it } from "vitest";

import type { AccessibleBrand } from "../auth/types";
import {
  buildChannelCopyTemplates,
  type BrandFactRecord,
  evaluateBrandConsistency,
} from "../brand-hub/consistency";
import { brandProfileUpdateSchema, createBrandFactSchema } from "../validations/brand";

const SAMPLE_BRAND: AccessibleBrand = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  name: "NusaLogistik B2B",
  bio: "Layanan distribusi kargo dan pergudangan B2B antar-kota di Pulau Jawa.",
  logoUrl: null,
  channelProfiles: {},
  autoReplyApprovedAt: null,
  industry: "logistik_distribusi",
  companySize: "11-50",
  websiteUrl: "https://contoh.nusalogistik.invalid",
  businessEmail: "halo@contoh-nusalogistik.invalid",
  businessPhone: "+622150000100",
  location: "Bekasi, Jawa Barat",
  targetAudience: "Distributor FMCG skala menengah di Jawa.",
  primaryChannels: ["linkedin", "instagram", "whatsapp", "email", "x"],
  colors: { primary: "#171717", secondary: "#525252", accent: "#b91c1c" },
  toneOfVoice: "Lugas dan berbasis data operasional.",
  automationPaused: false,
  isGuestDemo: true,
  onboardingCompletedAt: "2026-12-26T09:00:00.000Z",
};

const SAMPLE_FACTS: BrandFactRecord[] = [
  {
    id: "fact-1",
    category: "layanan",
    key: "layanan_utama",
    value: "Pengiriman pallet antar-kota SLA 24 sampai 48 jam kerja.",
    sourceUrl: "https://contoh.nusalogistik.invalid/sla",
    version: 1,
    updatedAt: "2026-12-26T09:00:00.000Z",
  },
  {
    id: "fact-2",
    category: "operasional",
    key: "jam_operasional",
    value: "Senin sampai Sabtu, 08.00 sampai 18.00 WIB.",
    sourceUrl: "https://contoh.nusalogistik.invalid/kontak",
    version: 1,
    updatedAt: "2026-12-26T09:00:00.000Z",
  },
  {
    id: "fact-3",
    category: "kontak",
    key: "email_bisnis",
    value: "halo@contoh-nusalogistik.invalid",
    sourceUrl: "https://contoh.nusalogistik.invalid/kontak",
    version: 1,
    updatedAt: "2026-12-26T09:00:00.000Z",
  },
  {
    id: "fact-4",
    category: "kontak",
    key: "whatsapp_bisnis",
    value: "+62 21 5000 0100",
    sourceUrl: "https://contoh.nusalogistik.invalid/kontak",
    version: 1,
    updatedAt: "2026-12-26T09:00:00.000Z",
  },
];

describe("Brand Hub validations & consistency", () => {
  it("validates brand profile update & fact creation schemas", () => {
    expect(
      brandProfileUpdateSchema.safeParse({
        name: SAMPLE_BRAND.name,
        industry: "logistik_distribusi",
        companySize: "11-50",
        websiteUrl: SAMPLE_BRAND.websiteUrl ?? "",
        location: SAMPLE_BRAND.location ?? "",
        bio: SAMPLE_BRAND.bio ?? "",
        targetAudience: SAMPLE_BRAND.targetAudience ?? "",
        toneOfVoice: SAMPLE_BRAND.toneOfVoice ?? "",
        primaryColor: "#171717",
        accentColor: "#b91c1c",
        primaryChannels: ["linkedin", "whatsapp"],
        businessEmail: SAMPLE_BRAND.businessEmail ?? "",
        businessPhone: SAMPLE_BRAND.businessPhone ?? "",
      }).success
    ).toBe(true);

    expect(
      createBrandFactSchema.safeParse({
        category: "harga",
        key: "tarif_reguler",
        value: "Rp 4.200/kg minimal 250 kg",
        sourceUrl: "",
      }).success
    ).toBe(true);
  });

  it("reports all checks as aligned when brand profile and facts match", () => {
    const checks = evaluateBrandConsistency(SAMPLE_BRAND, SAMPLE_FACTS);
    expect(checks.every((check) => check.status === "selaras")).toBe(true);
  });

  it("flags email mismatch as perlu_sinkron", () => {
    const checks = evaluateBrandConsistency(
      { ...SAMPLE_BRAND, businessEmail: "sales@lain.id" },
      SAMPLE_FACTS
    );
    const emailCheck = checks.find((c) => c.id === "contact_email");
    expect(emailCheck?.status).toBe("perlu_sinkron");
  });

  it("builds channel copy templates respecting Instagram 150 and X 160 limits", () => {
    const templates = buildChannelCopyTemplates(SAMPLE_BRAND, SAMPLE_FACTS);
    const ig = templates.find((t) => t.channel === "instagram");
    const x = templates.find((t) => t.channel === "x");

    expect(ig).toBeDefined();
    expect(x).toBeDefined();
    expect(ig!.text.length).toBeLessThanOrEqual(150);
    expect(x!.text.length).toBeLessThanOrEqual(160);
  });
});

