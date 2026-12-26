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
      colors: {
        primary: "#171717",
        secondary: "#525252",
        accent: "#b91c1c",
      },
      toneOfVoice:
        "Lugas, berbasis data operasional, ramah bisnis B2B, menghindari janji berlebihan.",
      automationPaused: false,
      isGuestDemo: options.isGuestDemo,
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
    ])
    .returning();

  const priceFact = insertedFacts[0];
  const slaFact = insertedFacts[1];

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

  const linkCode = `demo-${randomBytes(4).toString("hex")}`;
  const [attrLink] = await tx
    .insert(attributionLinks)
    .values({
      brandId,
      draftId: draft1.id,
      code: linkCode,
      targetUrl: "https://contoh.nusalogistik.invalid/konsultasi",
      clicks: 0,
    })
    .returning();

  const [lead1] = await tx
    .insert(leads)
    .values([
      {
        brandId,
        attributionLinkId: attrLink.id,
        companyName: "PT Contoh Distribusi Pangan",
        contactEmail: "pengadaan@contoh-pangan.invalid",
        contactPhone: "+620000000101",
        sourceUrl: "https://contoh-pangan.invalid",
        score: 82,
        scoreReason:
          "Data sintetis: kebutuhan pengiriman pallet rutin lintas Jawa di atas 300 kg/minggu.",
      },
      {
        brandId,
        attributionLinkId: null,
        companyName: "CV Sintetis Kemasan Nusantara",
        contactEmail: "ops@contoh-kemasan.invalid",
        contactPhone: "+620000000102",
        sourceUrl: "https://contoh-kemasan.invalid",
        score: 64,
        scoreReason:
          "Data sintetis: fokus distribusi regional Bandung dan sekitarnya.",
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

  const [conversation] = await tx
    .insert(conversations)
    .values({
      brandId,
      leadId: lead1.id,
      channel: "whatsapp",
      optOut: false,
      automationEnabled: true,
      escalatedToHuman: false,
      lastInboundAt: new Date(),
    })
    .returning();

  await tx.insert(messages).values([
    {
      brandId,
      conversationId: conversation.id,
      direction: "inbound",
      body: "Halo, jam operasional pengiriman gudang Bekasi sampai jam berapa ya?",
      riskLevel: "aman",
      factIds: [insertedFacts[2].id],
    },
    {
      brandId,
      conversationId: conversation.id,
      direction: "outbound",
      body: "Halo. Jam operasional kami Senin sampai Sabtu, 08.00 sampai 18.00 WIB. Jadwal muat darurat tersedia lewat perjanjian.",
      riskLevel: "aman",
      factIds: [insertedFacts[2].id],
    },
  ]);

  await tx.insert(approvalRequests).values({
    brandId,
    actionType: "publish_post",
    payloadJson: {
      draftId: draft1.id,
      channel: "linkedin",
      summary: "Persetujuan terbit draf edukasi tarif pallet koridor Jawa (data sintetis)",
    },
    status: "pending",
  });

  await tx.insert(executionTraces).values({
    brandId,
    runId: `seed-${randomBytes(4).toString("hex")}`,
    toolName: "seed_synthetic_brand",
    inputJson: { isGuestDemo: options.isGuestDemo },
    outputJson: {
      factsSeeded: insertedFacts.length,
      draftsSeeded: 2,
      leadsSeeded: 2,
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
