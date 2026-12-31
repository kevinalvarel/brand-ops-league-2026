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
  publishJobs,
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
  const nowMs = Date.now();
  const twoDaysAgo = new Date(nowMs - 1000 * 60 * 60 * 48);
  const tomorrowMorning = new Date(nowMs + 1000 * 60 * 60 * 24);
  const threeDaysLater = new Date(nowMs + 1000 * 60 * 60 * 72);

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
      autoReplyApprovedAt: options.onboardingCompleted ? new Date() : null,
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
        value:
          "Estimasi tiba 24 sampai 48 jam kerja untuk koridor Jakarta, Bandung, Semarang, dan Surabaya.",
        sourceUrl: "https://contoh.nusalogistik.invalid/sla",
        version: 1,
      },
      {
        brandId,
        category: "operasional",
        key: "jam_operasional",
        value:
          "Senin sampai Sabtu, 08.00 sampai 18.00 WIB. Jadwal muat darurat tersedia lewat perjanjian.",
        sourceUrl: "https://contoh.nusalogistik.invalid/kontak",
        version: 1,
      },
      {
        brandId,
        category: "faq",
        key: "asuransi_muatan",
        value:
          "Tersedia opsi asuransi kargo tambahan 0,2% dari nilai barang yang dideklarasikan.",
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
        value:
          "4 gudang konsolidasi di Bekasi, Bandung, Semarang, dan Sidoarjo.",
        sourceUrl: "https://contoh.nusalogistik.invalid/gudang",
        version: 1,
      },
      {
        brandId,
        category: "harga",
        key: "diskon_kontrak_tahunan",
        value:
          "Untuk komitmen di atas 10 ton/bulan, tersedia potongan kontrak tahunan sebesar 8% dari tarif reguler Rp 4.200/kg.",
        sourceUrl: "https://contoh.nusalogistik.invalid/kontrak-tahunan",
        version: 1,
      },
    ])
    .returning();

  const priceFact = insertedFacts[0];
  const slaFact = insertedFacts[1];
  const hoursFact = insertedFacts[2];
  const warehouseFact = insertedFacts[5];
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
        channels: ["linkedin", "instagram"],
        steps: [
          "Terbitkan studi efisiensi rute 4 gudang konsolidasi koridor Jawa di LinkedIn.",
          "Siapkan draf transparansi tarif pallet Rp 4.200/kg (minimal 250 kg) dan ajukan persetujuan manusia.",
          "Petakan prospek distributor FMCG rute Jakarta sampai Surabaya via Lead Finder.",
          "Evaluasi klik tautan atribusi /r/[code], respon Inbox, dan progres transaksi pada hari ke-14.",
        ],
        contentOutline: [
          {
            channel: "linkedin",
            title: "Transparansi tarif kargo pallet koridor Jawa",
            caption:
              "Biaya distribusi pallet antar-kota rute Jawa mulai Rp 4.200/kg (minimal 250 kg) dengan estimasi tiba 24 sampai 48 jam kerja.",
            dayOffset: 1,
          },
          {
            channel: "instagram",
            title: "Peta 4 gudang konsolidasi Jawa",
            caption:
              "4 gudang konsolidasi di Bekasi, Bandung, Semarang, dan Sidoarjo membantu pengiriman B2B lebih konsisten sepanjang minggu kerja.",
            dayOffset: 5,
          },
        ],
        leadCriteria:
          "Distributor FMCG dan manufaktur ringan koridor Jakarta, Bandung, Semarang, dan Surabaya dengan volume pengiriman rutin minimal 250 kg per jadwal.",
        citedFactIds: [priceFact.id, slaFact.id, warehouseFact.id],
        plannerMode: "agent_gemini",
      },
      status: "active",
    })
    .returning();

  const [draftPublished, draftReadyForDemo, draftInstagram] = await tx
    .insert(contentDrafts)
    .values([
      {
        brandId,
        campaignId: campaign.id,
        channel: "linkedin",
        caption:
          "Distribusi FMCG koridor Jakarta, Bandung, Semarang, dan Surabaya kini lebih terukur lewat 4 gudang konsolidasi dengan estimasi tiba 24 sampai 48 jam kerja. Konsultasikan rute pengiriman rutin Anda melalui tautan resmi kami.",
        status: "published",
        claimStatus: "bersumber",
        approvalStatus: "approved",
        scheduledAt: twoDaysAgo,
      },
      {
        brandId,
        campaignId: campaign.id,
        channel: "linkedin",
        caption:
          "Biaya distribusi pallet antar-kota rute Jawa mulai Rp 4.200/kg (minimal 250 kg) dengan estimasi tiba 24 sampai 48 jam kerja. Bandingkan efisiensi rute gudang Anda melalui tautan kami.",
        status: "ready",
        claimStatus: "bersumber",
        approvalStatus: "pending",
        scheduledAt: tomorrowMorning,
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
        scheduledAt: threeDaysLater,
      },
    ])
    .returning();

  await tx.insert(draftFactLinks).values([
    {
      brandId,
      draftId: draftPublished.id,
      factId: warehouseFact.id,
      factVersionUsed: warehouseFact.version,
      claimText: "4 gudang konsolidasi",
      status: "bersumber",
    },
    {
      brandId,
      draftId: draftPublished.id,
      factId: slaFact.id,
      factVersionUsed: slaFact.version,
      claimText: "estimasi tiba 24 sampai 48 jam kerja",
      status: "bersumber",
    },
    {
      brandId,
      draftId: draftReadyForDemo.id,
      factId: priceFact.id,
      factVersionUsed: priceFact.version,
      claimText: "mulai Rp 4.200/kg (minimal 250 kg)",
      status: "bersumber",
    },
    {
      brandId,
      draftId: draftReadyForDemo.id,
      factId: slaFact.id,
      factVersionUsed: slaFact.version,
      claimText: "estimasi tiba 24 sampai 48 jam kerja",
      status: "bersumber",
    },
    {
      brandId,
      draftId: draftInstagram.id,
      factId: warehouseFact.id,
      factVersionUsed: warehouseFact.version,
      claimText:
        "4 gudang konsolidasi di Bekasi, Bandung, Semarang, dan Sidoarjo",
      status: "bersumber",
    },
  ]);

  await tx.insert(publishJobs).values({
    brandId,
    draftId: draftPublished.id,
    idempotencyKey: `seed-pub-${draftPublished.id}`,
    status: "published",
    retryCount: 0,
    externalPostId: `demo-li-${randomBytes(3).toString("hex")}`,
    createdAt: twoDaysAgo,
    updatedAt: twoDaysAgo,
  });

  const linkCode = `pallet-jw-${randomBytes(3).toString("hex")}`;
  const [attrLink] = await tx
    .insert(attributionLinks)
    .values({
      brandId,
      draftId: draftPublished.id,
      code: linkCode,
      targetUrl: "https://contoh.nusalogistik.invalid/konsultasi",
      clicks: 12,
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
          "Data sintetis: kebutuhan kontrak rutin 12 ton/bulan rute Jakarta sampai Surabaya, cocok dengan profil ICP.",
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
          "Data sintetis: terdapat keluhan keterlambatan surat jalan yang memerlukan eskalasi tim manusia.",
      },
      {
        brandId,
        attributionLinkId: attrLink.id,
        companyName: "PT Mitra Pangan",
        contactEmail: "logistik@contoh-mitrapangan.invalid",
        contactPhone: "+620000000103",
        sourceUrl: "https://contoh-mitrapangan.invalid",
        score: 79,
        scoreReason:
          "Data sintetis: distributor pangan skala menengah yang masuk lewat konten LinkedIn dan menanyakan jam operasional gudang Bekasi.",
      },
    ])
    .returning();

  await tx.insert(deals).values([
    {
      brandId,
      leadId: lead1.id,
      attributionLinkId: attrLink.id,
      title: "Kontrak kargo pallet koridor Jakarta sampai Surabaya (contoh)",
      valueAmount: "25000000.00",
      status: "open",
    },
    {
      brandId,
      leadId: lead3.id,
      attributionLinkId: attrLink.id,
      title: "Pengiriman rutin pallet FMCG Bekasi sampai Semarang (contoh)",
      valueAmount: "18500000.00",
      status: "won",
    },
  ]);

  const threeHoursAgo = new Date(nowMs - 1000 * 60 * 60 * 3);
  const fiveHoursAgo = new Date(nowMs - 1000 * 60 * 60 * 5);
  const sevenHoursAgo = new Date(nowMs - 1000 * 60 * 60 * 7);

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
        lastInboundAt: threeHoursAgo,
        updatedAt: threeHoursAgo,
      },
      {
        brandId,
        leadId: lead2.id,
        channel: "whatsapp",
        optOut: false,
        automationEnabled: false,
        escalatedToHuman: true,
        lastInboundAt: fiveHoursAgo,
        updatedAt: fiveHoursAgo,
      },
      {
        brandId,
        leadId: lead3.id,
        channel: "whatsapp",
        optOut: false,
        automationEnabled: true,
        escalatedToHuman: false,
        lastInboundAt: sevenHoursAgo,
        updatedAt: sevenHoursAgo,
      },
    ])
    .returning();

  await tx.insert(messages).values([
    {
      brandId,
      conversationId: convSensitif.id,
      direction: "inbound",
      body: "Halo tim NusaLogistik, kalau kami kontrak rutin 12 ton per bulan rute Jakarta sampai Surabaya, apakah ada harga khusus?",
      riskLevel: "sensitif",
      factIds: [annualDiscountFact.id],
      createdAt: threeHoursAgo,
    },
    {
      brandId,
      conversationId: convBerisiko.id,
      direction: "inbound",
      body: "Komplain keterlambatan surat jalan pengiriman kemarin belum diterima gudang tujuan. Mohon segera ditindaklanjuti tim terkait.",
      riskLevel: "berisiko",
      factIds: [],
      createdAt: fiveHoursAgo,
    },
    {
      brandId,
      conversationId: convAman.id,
      direction: "inbound",
      body: "Halo, jam operasional pengiriman gudang Bekasi sampai jam berapa ya?",
      riskLevel: "aman",
      factIds: [hoursFact.id],
      createdAt: sevenHoursAgo,
    },
    {
      brandId,
      conversationId: convAman.id,
      direction: "outbound",
      body: "Halo. Jam operasional kami Senin sampai Sabtu, 08.00 sampai 18.00 WIB. Jadwal muat darurat tersedia lewat perjanjian.",
      riskLevel: "aman",
      factIds: [hoursFact.id],
      deliveryStatus: "simulated",
      idempotencyKey: `seed-aman-${convAman.id}`,
      createdAt: new Date(sevenHoursAgo.getTime() + 18 * 1000),
    },
  ]);

  const [apprPublish, apprSensitif] = await tx
    .insert(approvalRequests)
    .values([
      {
        brandId,
        actionType: "publish_post",
        payloadJson: {
          draftId: draftReadyForDemo.id,
          channel: "linkedin",
          summary:
            "Persetujuan terbit draf edukasi tarif pallet Rp 4.200/kg koridor Jawa (data sintetis)",
        },
        status: "pending",
      },
      {
        brandId,
        actionType: "send_message",
        payloadJson: {
          conversationId: convSensitif.id,
          companyName: "CV Karya Logam",
          channel: "whatsapp",
          body: "Untuk komitmen di atas 10 ton/bulan, tersedia potongan kontrak tahunan sebesar 8% dari tarif reguler Rp 4.200/kg. Apakah kami boleh menjadwalkan panggilan singkat besok pukul 10.00 WIB?",
          riskLevel: "sensitif",
          factIds: [annualDiscountFact.id],
        },
        status: "pending",
      },
    ])
    .returning({ id: approvalRequests.id });

  await tx.insert(executionTraces).values([
    {
      brandId,
      runId: `seed-${randomBytes(4).toString("hex")}`,
      toolName: "seed_synthetic_brand",
      inputJson: { isGuestDemo: options.isGuestDemo },
      outputJson: {
        factsSeeded: insertedFacts.length,
        draftsSeeded: 3,
        leadsSeeded: 3,
        dealsSeeded: 2,
      },
      latencyMs: 0,
      createdAt: twoDaysAgo,
    },
    {
      brandId,
      runId: `claims-${randomBytes(4).toString("hex")}`,
      toolName: "check_claims",
      approvalId: apprPublish.id,
      inputJson: {
        draftId: draftReadyForDemo.id,
        factsChecked: insertedFacts.length,
      },
      outputJson: {
        claimCount: 2,
        overallStatus: "bersumber",
        checkerMode: "agent_gemini",
      },
      latencyMs: 840,
      createdAt: fiveHoursAgo,
    },
    {
      brandId,
      runId: `inbox-${randomBytes(4).toString("hex")}`,
      toolName: "classify_inbound_message",
      approvalId: apprSensitif.id,
      inputJson: {
        channel: "whatsapp",
        companyName: "CV Karya Logam",
      },
      outputJson: {
        riskLevel: "sensitif",
        factCount: 1,
        classifierMode: "agent_gemini",
      },
      latencyMs: 720,
      createdAt: threeHoursAgo,
    },
  ]);

  const demoAccess = `synthetic-access-${randomBytes(12).toString("hex")}`;
  const demoRefresh = `synthetic-refresh-${randomBytes(12).toString("hex")}`;

  await tx.insert(oauthTokens).values({
    brandId,
    provider: "linkedin_demo",
    accountLabel: "NusaLogistik B2B (Simulasi OAuth)",
    encryptedAccessToken: encryptToken(demoAccess),
    encryptedRefreshToken: encryptToken(demoRefresh),
    scopes: ["w_member_social", "r_liteprofile"],
    expiresAt: new Date(nowMs + 1000 * 60 * 60 * 24 * 30),
  });

  return { brandId };
}
