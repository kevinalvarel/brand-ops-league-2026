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
  const daysAgo = (days: number, extraHours = 0) =>
    new Date(nowMs - (days * 24 + extraHours) * 60 * 60 * 1000);
  const twoDaysAgo = daysAgo(2);
  const tomorrowMorning = new Date(nowMs + 1000 * 60 * 60 * 24);
  const threeDaysLater = new Date(nowMs + 1000 * 60 * 60 * 72);
  const fiveDaysLater = new Date(nowMs + 1000 * 60 * 60 * 120);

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

  const [campaign, campaignPrev] = await tx
    .insert(campaigns)
    .values([
      {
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
        createdAt: daysAgo(12),
      },
      {
        brandId,
        prompt:
          "Bangun kepercayaan pabrik manufaktur ringan Jawa Tengah & Timur terhadap SLA pengiriman tepat waktu dan asuransi muatan.",
        planJson: {
          durationDays: 28,
          targetIndustry: "Manufaktur Ringan B2B",
          channels: ["linkedin", "x", "email"],
          steps: [
            "Publikasikan penjelasan SLA 24 sampai 48 jam kerja koridor Jawa.",
            "Bagikan opsi asuransi muatan 0,2% dari nilai barang yang dideklarasikan.",
            "Tindak lanjuti perusahaan yang mengklik tautan studi rute di Laporan.",
          ],
          contentOutline: [
            {
              channel: "linkedin",
              title: "Mengapa konsolidasi pallet menekan biaya kirim",
              caption:
                "Pengiriman pallet minimal 250 kg mulai Rp 4.200/kg dengan jadwal rutin 6 hari kerja.",
              dayOffset: 2,
            },
          ],
          leadCriteria:
            "Manajer operasional dan pengadaan manufaktur ringan dengan jadwal kirim mingguan antar-kota di Pulau Jawa.",
          citedFactIds: [priceFact.id, slaFact.id],
          plannerMode: "agent_gemini",
        },
        status: "completed",
        createdAt: daysAgo(27),
      },
    ])
    .returning();

  const [
    draftPublished,
    draftReadyForDemo,
    draftInstagram,
    draftPubWeek1,
    draftPubWeek2,
    draftPubWeek3,
    draftScheduled1,
    draftScheduled2,
    draftReady2,
    draftOnHold,
  ] = await tx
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
        createdAt: daysAgo(3),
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
        createdAt: daysAgo(1),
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
        createdAt: daysAgo(0, 6),
      },
      {
        brandId,
        campaignId: campaignPrev.id,
        channel: "linkedin",
        caption:
          "Menjaga kestabilan stok antarkota dimulai dari SLA pengiriman yang jelas: 24 sampai 48 jam kerja untuk rute utama Pulau Jawa.",
        status: "published",
        claimStatus: "bersumber",
        approvalStatus: "approved",
        scheduledAt: daysAgo(24),
        createdAt: daysAgo(25),
      },
      {
        brandId,
        campaignId: campaignPrev.id,
        channel: "instagram",
        caption:
          "Opsi asuransi kargo tambahan 0,2% dari nilai barang memberi ketenangan ekstra bagi pengiriman komponen dan produk FMCG bernilai tinggi.",
        status: "published",
        claimStatus: "bersumber",
        approvalStatus: "approved",
        scheduledAt: daysAgo(17),
        createdAt: daysAgo(19),
      },
      {
        brandId,
        campaignId: campaign.id,
        channel: "x",
        caption:
          "Pengiriman pallet rute Jawa mulai Rp 4.200/kg (min. 250 kg). Cek jadwal muat Senin sampai Sabtu di tautan resmi kami.",
        status: "published",
        claimStatus: "bersumber",
        approvalStatus: "approved",
        scheduledAt: daysAgo(10),
        createdAt: daysAgo(11),
      },
      {
        brandId,
        campaignId: campaign.id,
        channel: "instagram",
        caption:
          "Checklist singkat sebelum serah terima pallet ke gudang konsolidasi agar surat jalan dan estimasi tiba 24 sampai 48 jam berjalan lancar.",
        status: "scheduled",
        claimStatus: "bersumber",
        approvalStatus: "approved",
        scheduledAt: tomorrowMorning,
        createdAt: daysAgo(4),
      },
      {
        brandId,
        campaignId: campaign.id,
        channel: "email",
        caption:
          "Halo tim pengadaan, untuk komitmen di atas 10 ton/bulan tersedia potongan kontrak tahunan sebesar 8% dari tarif reguler Rp 4.200/kg.",
        status: "scheduled",
        claimStatus: "bersumber",
        approvalStatus: "approved",
        scheduledAt: fiveDaysLater,
        createdAt: daysAgo(5),
      },
      {
        brandId,
        campaignId: campaign.id,
        channel: "x",
        caption:
          "Empat titik gudang konsolidasi (Bekasi, Bandung, Semarang, Sidoarjo) memangkas waktu transit kargo rutin B2B.",
        status: "ready",
        claimStatus: "bersumber",
        approvalStatus: "approved",
        scheduledAt: threeDaysLater,
        createdAt: daysAgo(2),
      },
      {
        brandId,
        campaignId: campaign.id,
        channel: "linkedin",
        caption:
          "Promo khusus pengiriman antar-kota dengan potongan 15% untuk kontrak awal tanpa batas minimal berat.",
        status: "on_hold",
        claimStatus: "tanpa_sumber",
        approvalStatus: "pending",
        scheduledAt: fiveDaysLater,
        createdAt: daysAgo(6),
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
    {
      brandId,
      draftId: draftPubWeek1.id,
      factId: slaFact.id,
      factVersionUsed: slaFact.version,
      claimText: "24 sampai 48 jam kerja",
      status: "bersumber",
    },
    {
      brandId,
      draftId: draftPubWeek3.id,
      factId: priceFact.id,
      factVersionUsed: priceFact.version,
      claimText: "mulai Rp 4.200/kg (min. 250 kg)",
      status: "bersumber",
    },
    {
      brandId,
      draftId: draftScheduled2.id,
      factId: annualDiscountFact.id,
      factVersionUsed: annualDiscountFact.version,
      claimText: "potongan kontrak tahunan sebesar 8%",
      status: "bersumber",
    },
    {
      brandId,
      draftId: draftScheduled1.id,
      factId: slaFact.id,
      factVersionUsed: slaFact.version,
      claimText: "24 sampai 48 jam",
      status: "bersumber",
    },
    {
      brandId,
      draftId: draftReady2.id,
      factId: warehouseFact.id,
      factVersionUsed: warehouseFact.version,
      claimText: "Empat titik gudang konsolidasi",
      status: "bersumber",
    },
    {
      brandId,
      draftId: draftOnHold.id,
      factId: annualDiscountFact.id,
      factVersionUsed: annualDiscountFact.version,
      claimText: "potongan 15% untuk kontrak awal",
      status: "tanpa_sumber",
    },
  ]);

  await tx.insert(publishJobs).values([
    {
      brandId,
      draftId: draftPubWeek1.id,
      idempotencyKey: `seed-pub-${draftPubWeek1.id}`,
      status: "published",
      retryCount: 0,
      externalPostId: `demo-li-${randomBytes(3).toString("hex")}`,
      createdAt: daysAgo(24),
      updatedAt: daysAgo(24),
    },
    {
      brandId,
      draftId: draftPubWeek2.id,
      idempotencyKey: `seed-pub-${draftPubWeek2.id}`,
      status: "published",
      retryCount: 0,
      externalPostId: `demo-ig-${randomBytes(3).toString("hex")}`,
      createdAt: daysAgo(17),
      updatedAt: daysAgo(17),
    },
    {
      brandId,
      draftId: draftPubWeek3.id,
      idempotencyKey: `seed-pub-${draftPubWeek3.id}`,
      status: "published",
      retryCount: 0,
      externalPostId: `demo-x-${randomBytes(3).toString("hex")}`,
      createdAt: daysAgo(10),
      updatedAt: daysAgo(10),
    },
    {
      brandId,
      draftId: draftPublished.id,
      idempotencyKey: `seed-pub-${draftPublished.id}`,
      status: "published",
      retryCount: 0,
      externalPostId: `demo-li-${randomBytes(3).toString("hex")}`,
      createdAt: twoDaysAgo,
      updatedAt: twoDaysAgo,
    },
    {
      brandId,
      draftId: draftScheduled1.id,
      idempotencyKey: `seed-sch-${draftScheduled1.id}`,
      status: "queued",
      retryCount: 0,
      createdAt: daysAgo(4),
      updatedAt: daysAgo(4),
    },
  ]);

  const [attrLink, attrLinkW1, attrLinkW2, attrLinkW3] = await tx
    .insert(attributionLinks)
    .values([
      {
        brandId,
        draftId: draftPublished.id,
        code: `pallet-jw-${randomBytes(3).toString("hex")}`,
        targetUrl: "https://contoh.nusalogistik.invalid/konsultasi",
        clicks: 12,
        createdAt: twoDaysAgo,
      },
      {
        brandId,
        draftId: draftPubWeek1.id,
        code: `sla-jawa-${randomBytes(3).toString("hex")}`,
        targetUrl: "https://contoh.nusalogistik.invalid/sla",
        clicks: 19,
        createdAt: daysAgo(24),
      },
      {
        brandId,
        draftId: draftPubWeek2.id,
        code: `asuransi-${randomBytes(3).toString("hex")}`,
        targetUrl: "https://contoh.nusalogistik.invalid/faq",
        clicks: 8,
        createdAt: daysAgo(17),
      },
      {
        brandId,
        draftId: draftPubWeek3.id,
        code: `tarif-x-${randomBytes(3).toString("hex")}`,
        targetUrl: "https://contoh.nusalogistik.invalid/tarif-2026",
        clicks: 15,
        createdAt: daysAgo(10),
      },
    ])
    .returning();

  const [
    lead1,
    lead2,
    lead3,
    lead4,
    lead5,
    lead6,
    lead7,
    lead8,
    lead9,
    lead10,
  ] = await tx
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
        createdAt: daysAgo(2),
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
        createdAt: daysAgo(5),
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
        createdAt: daysAgo(1),
      },
      {
        brandId,
        attributionLinkId: attrLinkW1.id,
        companyName: "PT Sinar Distribusi",
        contactEmail: "supply@contoh-sinardistribusi.invalid",
        contactPhone: "+620000000104",
        sourceUrl: "https://contoh-sinardistribusi.invalid",
        score: 93,
        scoreReason:
          "Data sintetis: distributor FMCG 4 kota dengan volume pallet rutin mingguan di atas 15 ton/bulan.",
        createdAt: daysAgo(25),
      },
      {
        brandId,
        attributionLinkId: attrLinkW1.id,
        companyName: "CV Bumi Kemasan",
        contactEmail: "purchasing@contoh-bumikemasan.invalid",
        contactPhone: "+620000000105",
        sourceUrl: "https://contoh-bumikemasan.invalid",
        score: 74,
        scoreReason:
          "Data sintetis: pabrik kemasan karton di Bandung dengan rute rutin ke Bekasi dan Semarang.",
        createdAt: daysAgo(23),
      },
      {
        brandId,
        attributionLinkId: attrLinkW2.id,
        companyName: "PT Sentosa Beverage",
        contactEmail: "ops@contoh-sentosabev.invalid",
        contactPhone: "+620000000106",
        sourceUrl: "https://contoh-sentosabev.invalid",
        score: 85,
        scoreReason:
          "Data sintetis: distribusi minuman kemasan rute Jawa Tengah ke Jawa Timur yang membutuhkan asuransi kargo.",
        createdAt: daysAgo(18),
      },
      {
        brandId,
        attributionLinkId: attrLinkW2.id,
        companyName: "UD Jaya Teknik",
        contactEmail: "admin@contoh-jayateknik.invalid",
        contactPhone: "+620000000107",
        sourceUrl: "https://contoh-jayateknik.invalid",
        score: 44,
        scoreReason:
          "Data sintetis: volume pengiriman masih di bawah minimal pallet 250 kg sehingga belum menjadi prioritas.",
        createdAt: daysAgo(16),
      },
      {
        brandId,
        attributionLinkId: attrLinkW3.id,
        companyName: "PT Harmoni Agro",
        contactEmail: "gudang@contoh-harmoniagro.invalid",
        contactPhone: "+620000000108",
        sourceUrl: "https://contoh-harmoniagro.invalid",
        score: 82,
        scoreReason:
          "Data sintetis: pengirim produk pangan olahan dengan jadwal muat tetap tiap Senin dan Kamis.",
        createdAt: daysAgo(11),
      },
      {
        brandId,
        attributionLinkId: attrLinkW3.id,
        companyName: "CV Cipta Plastika",
        contactEmail: "sales@contoh-ciptaplastika.invalid",
        contactPhone: "+620000000109",
        sourceUrl: "https://contoh-ciptaplastika.invalid",
        score: 68,
        scoreReason:
          "Data sintetis: manufaktur ringan di Sidoarjo yang menanyakan ketersediaan gudang konsolidasi Bekasi.",
        createdAt: daysAgo(9),
      },
      {
        brandId,
        attributionLinkId: attrLink.id,
        companyName: "PT Prima Medika",
        contactEmail: "logistik@contoh-primamedika.invalid",
        contactPhone: "+620000000110",
        sourceUrl: "https://contoh-primamedika.invalid",
        score: 77,
        scoreReason:
          "Data sintetis: distributor alat kesehatan non-suhu dengan kebutuhan SLA 24 sampai 48 jam kerja.",
        createdAt: daysAgo(3),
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
      createdAt: daysAgo(2),
      updatedAt: daysAgo(1),
    },
    {
      brandId,
      leadId: lead3.id,
      attributionLinkId: attrLink.id,
      title: "Pengiriman rutin pallet FMCG Bekasi sampai Semarang (contoh)",
      valueAmount: "18500000.00",
      status: "won",
      createdAt: daysAgo(4),
      updatedAt: daysAgo(1),
    },
    {
      brandId,
      leadId: lead4.id,
      attributionLinkId: attrLinkW1.id,
      title: "Distribusi tahunan FMCG 4 gudang Jawa (contoh)",
      valueAmount: "48000000.00",
      status: "won",
      createdAt: daysAgo(22),
      updatedAt: daysAgo(12),
    },
    {
      brandId,
      leadId: lead6.id,
      attributionLinkId: attrLinkW2.id,
      title: "Kontrak pallet minuman kemasan + asuransi kargo (contoh)",
      valueAmount: "31000000.00",
      status: "open",
      createdAt: daysAgo(15),
      updatedAt: daysAgo(7),
    },
    {
      brandId,
      leadId: lead8.id,
      attributionLinkId: attrLinkW3.id,
      title: "Jadwal muat rutin Senin & Kamis koridor Jawa (contoh)",
      valueAmount: "22000000.00",
      status: "open",
      createdAt: daysAgo(9),
      updatedAt: daysAgo(4),
    },
    {
      brandId,
      leadId: lead7.id,
      attributionLinkId: attrLinkW2.id,
      title: "Permintaan kirim paket satuan di bawah 250 kg (contoh)",
      valueAmount: "4500000.00",
      status: "lost",
      createdAt: daysAgo(14),
      updatedAt: daysAgo(10),
    },
  ]);

  const threeHoursAgo = new Date(nowMs - 1000 * 60 * 60 * 3);
  const fiveHoursAgo = new Date(nowMs - 1000 * 60 * 60 * 5);
  const sevenHoursAgo = new Date(nowMs - 1000 * 60 * 60 * 7);

  const [
    convSensitif,
    convBerisiko,
    convAman,
    convSinar,
    convSentosa,
    convHarmoni,
    convPrima,
  ] = await tx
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
      {
        brandId,
        leadId: lead4.id,
        channel: "email",
        optOut: false,
        automationEnabled: true,
        escalatedToHuman: false,
        lastInboundAt: daysAgo(24),
        updatedAt: daysAgo(22),
      },
      {
        brandId,
        leadId: lead6.id,
        channel: "whatsapp",
        optOut: false,
        automationEnabled: true,
        escalatedToHuman: false,
        lastInboundAt: daysAgo(16),
        updatedAt: daysAgo(15),
      },
      {
        brandId,
        leadId: lead8.id,
        channel: "email",
        optOut: false,
        automationEnabled: true,
        escalatedToHuman: false,
        lastInboundAt: daysAgo(10),
        updatedAt: daysAgo(9),
      },
      {
        brandId,
        leadId: lead10.id,
        channel: "whatsapp",
        optOut: false,
        automationEnabled: true,
        escalatedToHuman: false,
        lastInboundAt: daysAgo(3),
        updatedAt: daysAgo(3),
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
    // Week 1 activity
    {
      brandId,
      conversationId: convSinar.id,
      direction: "inbound",
      body: "Kami melihat artikel SLA 24-48 jam. Bisa kirimkan detail tarif untuk rute Bekasi ke Surabaya?",
      riskLevel: "sensitif",
      factIds: [priceFact.id, slaFact.id],
      createdAt: daysAgo(26),
    },
    {
      brandId,
      conversationId: convSinar.id,
      direction: "outbound",
      body: "Tarif reguler kami Rp 4.200/kg minimal 250 kg dengan estimasi tiba 24 sampai 48 jam kerja untuk koridor Jawa.",
      riskLevel: "sensitif",
      factIds: [priceFact.id, slaFact.id],
      deliveryStatus: "simulated",
      idempotencyKey: `seed-w1-${convSinar.id}-1`,
      createdAt: daysAgo(25, 22),
    },
    {
      brandId,
      conversationId: convSinar.id,
      direction: "inbound",
      body: "Apakah tersedia asuransi muatan tambahan untuk produk FMCG?",
      riskLevel: "aman",
      factIds: [],
      createdAt: daysAgo(24),
    },
    {
      brandId,
      conversationId: convSinar.id,
      direction: "inbound",
      body: "Baik, kami setuju lanjutkan penawaran kontrak tahunan.",
      riskLevel: "sensitif",
      factIds: [annualDiscountFact.id],
      createdAt: daysAgo(22),
    },
    // Week 2 activity
    {
      brandId,
      conversationId: convSentosa.id,
      direction: "inbound",
      body: "Selamat pagi, apakah gudang konsolidasi ada di Semarang dan Sidoarjo?",
      riskLevel: "aman",
      factIds: [warehouseFact.id],
      createdAt: daysAgo(19),
    },
    {
      brandId,
      conversationId: convSentosa.id,
      direction: "inbound",
      body: "Berapa biaya opsi asuransi kargo tambahan per pengiriman?",
      riskLevel: "aman",
      factIds: [],
      createdAt: daysAgo(17),
    },
    {
      brandId,
      conversationId: convSentosa.id,
      direction: "inbound",
      body: "Boleh jadwalkan panggilan pembahasan pengiriman rutin 10 ton per bulan?",
      riskLevel: "sensitif",
      factIds: [annualDiscountFact.id],
      createdAt: daysAgo(16),
    },
    {
      brandId,
      conversationId: convSentosa.id,
      direction: "inbound",
      body: "Mohon lampirkan juga jadwal operasional muat hari Sabtu.",
      riskLevel: "aman",
      factIds: [hoursFact.id],
      createdAt: daysAgo(15),
    },
    {
      brandId,
      conversationId: convSentosa.id,
      direction: "outbound",
      body: "Jam operasional kami Senin sampai Sabtu, 08.00 sampai 18.00 WIB. Jadwal muat darurat tersedia lewat perjanjian.",
      riskLevel: "aman",
      factIds: [hoursFact.id],
      deliveryStatus: "simulated",
      idempotencyKey: `seed-w2-${convSentosa.id}-1`,
      createdAt: daysAgo(14, 23),
    },
    // Week 3 activity
    {
      brandId,
      conversationId: convHarmoni.id,
      direction: "inbound",
      body: "Kami butuh pengiriman pallet setiap Senin dan Kamis. Apakah ada potongan kontrak tahunan?",
      riskLevel: "sensitif",
      factIds: [annualDiscountFact.id],
      createdAt: daysAgo(12),
    },
    {
      brandId,
      conversationId: convHarmoni.id,
      direction: "inbound",
      body: "Lokasi gudang konsolidasi mana yang paling dekat dengan area Cikarang/Bekasi?",
      riskLevel: "aman",
      factIds: [warehouseFact.id],
      createdAt: daysAgo(10),
    },
    {
      brandId,
      conversationId: convHarmoni.id,
      direction: "inbound",
      body: "Terima kasih, tim kami sedang meninjau penawarannya.",
      riskLevel: "aman",
      factIds: [],
      createdAt: daysAgo(9),
    },
    // Week 4 earlier days (populates 7-day sparkline!)
    {
      brandId,
      conversationId: convPrima.id,
      direction: "inbound",
      body: "Apakah bisa muat pallet di hari Sabtu pagi?",
      riskLevel: "aman",
      factIds: [hoursFact.id],
      createdAt: daysAgo(6),
    },
    {
      brandId,
      conversationId: convPrima.id,
      direction: "inbound",
      body: "Untuk alat kesehatan non-suhu, apakah SLA 24-48 jam berlaku ke Bandung?",
      riskLevel: "aman",
      factIds: [slaFact.id],
      createdAt: daysAgo(4),
    },
    {
      brandId,
      conversationId: convPrima.id,
      direction: "inbound",
      body: "Baik, mohon kirim draf jadwal pickup minggu depan.",
      riskLevel: "sensitif",
      factIds: [slaFact.id],
      createdAt: daysAgo(3),
    },
    {
      brandId,
      conversationId: convPrima.id,
      direction: "outbound",
      body: "Estimasi tiba 24 sampai 48 jam kerja untuk koridor Jakarta, Bandung, Semarang, dan Surabaya. Tim kami akan mengonfirmasi slot pickup.",
      riskLevel: "sensitif",
      factIds: [slaFact.id],
      deliveryStatus: "simulated",
      idempotencyKey: `seed-w4-${convPrima.id}-1`,
      createdAt: daysAgo(2, 20),
    },
    {
      brandId,
      conversationId: convAman.id,
      direction: "inbound",
      body: "Apakah pengiriman pallet minimal 250 kg bisa digabung dua jenis barang?",
      riskLevel: "aman",
      factIds: [priceFact.id],
      createdAt: daysAgo(1),
    },
    {
      brandId,
      conversationId: convAman.id,
      direction: "outbound",
      body: "Bisa selama masih dalam satu surat jalan dan memenuhi ketentuan pengemasan pallet.",
      riskLevel: "aman",
      factIds: [priceFact.id],
      deliveryStatus: "simulated",
      idempotencyKey: `seed-w4-${convAman.id}-1`,
      createdAt: daysAgo(1, -1),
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
        createdAt: daysAgo(1),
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
        createdAt: threeHoursAgo,
      },
      {
        brandId,
        actionType: "publish_post",
        payloadJson: {
          draftId: draftPublished.id,
          channel: "linkedin",
          summary: "Publikasi studi rute 4 gudang konsolidasi Pulau Jawa",
        },
        status: "approved",
        reviewedBy: options.ownerUserId ?? null,
        reviewedAt: daysAgo(2),
        createdAt: daysAgo(3),
      },
      {
        brandId,
        actionType: "publish_post",
        payloadJson: {
          draftId: draftScheduled1.id,
          channel: "instagram",
          summary: "Checklist serah terima pallet ke gudang konsolidasi",
        },
        status: "approved",
        reviewedBy: options.ownerUserId ?? null,
        reviewedAt: daysAgo(4),
        createdAt: daysAgo(5),
      },
      {
        brandId,
        actionType: "send_message",
        payloadJson: {
          conversationId: convPrima.id,
          companyName: "PT Prima Medika",
          channel: "whatsapp",
          body: "Konfirmasi SLA 24-48 jam kerja koridor Bandung untuk produk non-suhu.",
          riskLevel: "sensitif",
          factIds: [slaFact.id],
        },
        status: "approved",
        reviewedBy: options.ownerUserId ?? null,
        reviewedAt: daysAgo(2),
        createdAt: daysAgo(4),
      },
      {
        brandId,
        actionType: "review_outdated_claims",
        payloadJson: {
          draftId: draftOnHold.id,
          channel: "linkedin",
          summary: "Draf ditahan karena klaim potongan 15% tidak ada di Data Bisnis",
        },
        status: "rejected",
        reviewedBy: options.ownerUserId ?? null,
        reviewedAt: daysAgo(5),
        createdAt: daysAgo(6),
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
        draftsSeeded: 10,
        leadsSeeded: 10,
        dealsSeeded: 6,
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
