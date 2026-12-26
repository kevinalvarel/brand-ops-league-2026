import { randomBytes } from "node:crypto";

import type { AppTransaction } from "../db";
import {
  approvalRequests,
  attributionLinks,
  brandFacts,
  brands,
  campaigns,
  contentDrafts,
  conversations,
  deals,
  draftFactLinks,
  executionTraces,
  leads,
  messages,
  oauthTokens,
} from "../db/schema";
import { encryptToken } from "../lib/crypto";

export interface SeedSyntheticBrandOptions {
  ownerUserId?: string;
  guestSessionId?: string;
  isGuestDemo: boolean;
  onboardingCompleted?: boolean;
}

export async function seedSyntheticBrand(
  tx: AppTransaction,
  options: SeedSyntheticBrandOptions
): Promise<{ brandId: string }> {
  const [brand] = await tx
    .insert(brands)
    .values({
      ownerUserId: options.ownerUserId ?? null,
      guestSessionId: options.guestSessionId ?? null,
      name: "NusaLogistik B2B",
      bio: "Layanan distribusi kargo dan pergudangan B2B antar-kota untuk distributor FMCG dan manufaktur ringan di Indonesia. (Data sintetis demo)",
      industry: "logistik_distribusi",
      companySize: "11-50",
      websiteUrl: "https://contoh.nusalogistik.invalid",
      businessEmail: "halo@contoh-nusalogistik.invalid",
      businessPhone: "+622150000100",
      location: "Bekasi, Jawa Barat",
      targetAudience:
        "Distributor FMCG dan manufaktur ringan skala menengah di koridor Jakarta, Bandung, Semarang, dan Surabaya.",
      primaryChannels: ["linkedin", "instagram", "whatsapp", "email"],
      colors: {
        primary: "#171717",
        secondary: "#525252",
        accent: "#b91c1c",
      },
      toneOfVoice:
        "Lugas, berbasis data operasional, ramah bisnis B2B, menghindari janji berlebihan.",
      automationPaused: false,
      isGuestDemo: options.isGuestDemo,
      onboardingCompletedAt: options.onboardingCompleted ? new Date() : null,
    })
    .returning({ id: brands.id });

  const brandId = brand.id;

  const insertedFacts = await tx
    .insert(brandFacts)
    .values([
      {
        brandId,
        category: "harga",
        key: "paket_kargo_reguler",
        value: "Rp 4.200/kg untuk pengiriman pallet minimal 250 kg rute Jawa.",
        sourceUrl: "https://contoh.nusalogistik.invalid/tarif-2026",
        version: 1,
      },
      {
        brandId,
        category: "layanan",
        key: "sla_pengiriman_jawa",
        value: "Estimasi tiba 24 sampai 48 jam kerja untuk koridor Jakarta, Bandung, Semarang, dan Surabaya.",
        sourceUrl: "https://contoh.nusalogistik.invalid/sla",
        version: 1,
      },
      {
        brandId,
        category: "operasional",
        key: "jam_operasional",
        value: "Senin sampai Sabtu, 08.00 sampai 18.00 WIB. Jadwal muat darurat tersedia lewat perjanjian.",
        sourceUrl: "https://contoh.nusalogistik.invalid/kontak",
        version: 1,
      },
      {
        brandId,
        category: "faq",
        key: "asuransi_muatan",
        value: "Tersedia opsi asuransi kargo tambahan 0,2% dari nilai barang yang dideklarasikan.",
        sourceUrl: "https://contoh.nusalogistik.invalid/faq",
        version: 1,
      },
      {
        brandId,
        category: "kontak",
        key: "email_sales",
        value: "halo@contoh-nusalogistik.invalid",
        sourceUrl: "https://contoh.nusalogistik.invalid/kontak",
        version: 1,
      },
      {
        brandId,
        category: "fasilitas",
        key: "cakupan_gudang",
        value: "4 gudang konsolidasi di Bekasi, Bandung, Semarang, dan Sidoarjo.",
        sourceUrl: "https://contoh.nusalogistik.invalid/gudang",
        version: 1,
      },
      {
        brandId,
        category: "harga",
        key: "diskon_kontrak_tahunan",
        value:
          "Untuk komitmen di atas 10 ton/bulan, tersedia potongan kontrak tahunan sebesar 8% dari tarif reguler Rp 4.500/kg.",
        sourceUrl: "https://contoh.nusalogistik.invalid/kontrak-tahunan",
        version: 2,
      },
    ])
    .returning();

  const priceFact = insertedFacts[0];
  const slaFact = insertedFacts[1];
  const hoursFact = insertedFacts[2];
  const annualDiscountFact = insertedFacts[6];

  const [campaign] = await tx
    .insert(campaigns)
    .values({
      brandId,
      prompt:
        "Cari distributor FMCG skala menengah di Pulau Jawa dan siapkan kampanye edukasi efisiensi kargo 2 minggu.",
      planJson: {
        durationDays: 14,
        targetIndustry: "Distributor FMCG B2B",
        steps: [
          "Susun 2 konten edukasi biaya pengiriman pallet",
          "Petakan prospek distributor rute Jakarta sampai Surabaya",
          "Siapkan draf outreach berbasis fakta Brand Hub",
        ],
      },
      status: "active",
    })
    .returning();

  const [draft1] = await tx
    .insert(contentDrafts)
    .values([
      {
        brandId,
        campaignId: campaign.id,
        channel: "linkedin",
        caption:
          "Biaya distribusi pallet antar-kota rute Jawa mulai Rp 4.200/kg (minimal 250 kg) dengan estimasi tiba 24 sampai 48 jam kerja. Bandingkan efisiensi rute gudang Anda melalui tautan kami.",
        status: "ready",
        claimStatus: "bersumber",
        approvalStatus: "pending",
      },
      {
        brandId,
        campaignId: campaign.id,
        channel: "instagram",
        caption:
          "4 gudang konsolidasi di Bekasi, Bandung, Semarang, dan Sidoarjo membantu pengiriman B2B lebih konsisten sepanjang minggu kerja.",
        status: "draft",
        claimStatus: "bersumber",
        approvalStatus: "pending",
      },
    ])
    .returning();

  await tx.insert(draftFactLinks).values([
    {
      brandId,
      draftId: draft1.id,
      factId: priceFact.id,
      factVersionUsed: priceFact.version,
      claimText: "mulai Rp 4.200/kg (minimal 250 kg)",
      status: "bersumber",
    },
    {
      brandId,
      draftId: draft1.id,
      factId: slaFact.id,
      factVersionUsed: slaFact.version,
      claimText: "estimasi tiba 24 sampai 48 jam kerja",
      status: "bersumber",
    },
  ]);

  const linkCode = `pallet-jw-${randomBytes(3).toString("hex")}`;
  const [attrLink] = await tx
    .insert(attributionLinks)
    .values({
      brandId,
      draftId: draft1.id,
      code: linkCode,
      targetUrl: "https://contoh.nusalogistik.invalid/konsultasi",
      clicks: 4,
    })
    .returning();

  const [lead1, lead2, lead3] = await tx
    .insert(leads)
    .values([
      {
        brandId,
        attributionLinkId: attrLink.id,
        companyName: "CV Karya Logam",
        contactEmail: "pengadaan@contoh-karyalogam.invalid",
        contactPhone: "+620000000101",
        sourceUrl: "https://contoh-karyalogam.invalid",
        score: 88,
        scoreReason:
          "Data sintetis: kebutuhan kontrak rutin 12 ton/bulan rute Jakarta sampai Surabaya.",
      },
      {
        brandId,
        attributionLinkId: null,
        companyName: "UD Maju Bersama",
        contactEmail: "ops@contoh-majubersama.invalid",
        contactPhone: "+620000000102",
        sourceUrl: "https://contoh-majubersama.invalid",
        score: 52,
        scoreReason:
          "Data sintetis: terdapat keluhan keterlambatan surat jalan yang perlu eskalasi manusia.",
      },
      {
        brandId,
        attributionLinkId: null,
        companyName: "PT Mitra Pangan",
        contactEmail: "logistik@contoh-mitrapangan.invalid",
        contactPhone: "+620000000103",
        sourceUrl: "https://contoh-mitrapangan.invalid",
        score: 76,
        scoreReason:
          "Data sintetis: menanyakan jam operasional gudang Cikarang dan Bekasi.",
      },
    ])
    .returning();

  await tx.insert(deals).values({
    brandId,
    leadId: lead1.id,
    attributionLinkId: attrLink.id,
    title: "Kontrak kargo pallet koridor Jakarta - Surabaya (contoh)",
    valueAmount: "25000000.00",
    status: "open",
  });

  const nowMs = Date.now();
  const fiveHoursAgo = new Date(nowMs - 1000 * 60 * 60 * 5);
  const sevenHoursAgo = new Date(nowMs - 1000 * 60 * 60 * 7);
  const tenHoursAgo = new Date(nowMs - 1000 * 60 * 60 * 10);

  const [convSensitif, convBerisiko, convAman] = await tx
    .insert(conversations)
    .values([
      {
        brandId,
        leadId: lead1.id,
        channel: "whatsapp",
        optOut: false,
        automationEnabled: true,
        escalatedToHuman: false,
        lastInboundAt: fiveHoursAgo,
        updatedAt: fiveHoursAgo,
      },
      {
        brandId,
        leadId: lead2.id,
        channel: "whatsapp",
        optOut: false,
        automationEnabled: false,
        escalatedToHuman: true,
        lastInboundAt: sevenHoursAgo,
        updatedAt: sevenHoursAgo,
      },
      {
        brandId,
        leadId: lead3.id,
        channel: "whatsapp",
        optOut: false,
        automationEnabled: true,
        escalatedToHuman: false,
        lastInboundAt: tenHoursAgo,
        updatedAt: tenHoursAgo,
      },
    ])
    .returning();

  await tx.insert(messages).values([
    {
      brandId,
      conversationId: convSensitif.id,
      direction: "inbound",
      body: "Halo tim NusaLogistik, kalau kami kontrak rutin 12 ton per bulan rute Jakarta-Surabaya, apakah ada harga khusus?",
      riskLevel: "sensitif",
      factIds: [annualDiscountFact.id],
      createdAt: fiveHoursAgo,
    },
    {
      brandId,
      conversationId: convBerisiko.id,
      direction: "inbound",
      body: "Komplain keterlambatan surat jalan pengiriman kemarin belum diterima gudang tujuan. Mohon segera ditindaklanjuti tim terkait.",
      riskLevel: "berisiko",
      factIds: [],
      createdAt: sevenHoursAgo,
    },
    {
      brandId,
      conversationId: convAman.id,
      direction: "inbound",
      body: "Halo, jam operasional pengiriman gudang Cikarang sampai jam berapa ya?",
      riskLevel: "aman",
      factIds: [hoursFact.id],
      createdAt: tenHoursAgo,
    },
    {
      brandId,
      conversationId: convAman.id,
      direction: "outbound",
      body: "Halo. Jam operasional kami Senin sampai Sabtu, 08.00 sampai 18.00 WIB. Jadwal muat darurat tersedia lewat perjanjian.",
      riskLevel: "aman",
      factIds: [hoursFact.id],
      idempotencyKey: `seed-aman-${convAman.id}`,
      createdAt: new Date(tenHoursAgo.getTime() + 20 * 1000),
    },
  ]);

  await tx.insert(approvalRequests).values([
    {
      brandId,
      actionType: "publish_post",
      payloadJson: {
        draftId: draft1.id,
        channel: "linkedin",
        summary:
          "Persetujuan terbit draf edukasi tarif pallet koridor Jawa (data sintetis)",
      },
      status: "pending",
    },
    {
      brandId,
      actionType: "send_message",
      payloadJson: {
        conversationId: convSensitif.id,
        body: "Untuk komitmen di atas 10 ton/bulan, tersedia potongan kontrak tahunan sebesar 8% dari tarif reguler Rp 4.500/kg. Apakah kami boleh menjadwalkan panggilan singkat besok pukul 10.00 WIB?",
        riskLevel: "sensitif",
        factIds: [annualDiscountFact.id],
      },
      status: "pending",
    },
  ]);

  await tx.insert(executionTraces).values({
    brandId,
    runId: `seed-${randomBytes(4).toString("hex")}`,
    toolName: "seed_synthetic_brand",
    inputJson: { isGuestDemo: options.isGuestDemo },
    outputJson: {
      factsSeeded: insertedFacts.length,
      draftsSeeded: 2,
      leadsSeeded: 3,
    },
    latencyMs: 0,
  });

  // Encrypted placeholder OAuth token so the AES-256-GCM vault & revoke flow
  // can be exercised immediately in Stage P0A without exposing live credentials.
  const demoAccess = `synthetic-access-${randomBytes(12).toString("hex")}`;
  const demoRefresh = `synthetic-refresh-${randomBytes(12).toString("hex")}`;

  await tx.insert(oauthTokens).values({
    brandId,
    provider: "linkedin_demo",
    accountLabel: "NusaLogistik B2B (Simulasi OAuth)",
    encryptedAccessToken: encryptToken(demoAccess),
    encryptedRefreshToken: encryptToken(demoRefresh),
    scopes: ["w_member_social", "r_liteprofile"],
    expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
  });

  return { brandId };
}
