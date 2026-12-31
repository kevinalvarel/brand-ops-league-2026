import type { AccessibleBrand } from "@/lib/auth/types";
import { getChannelLabel, getIndustryLabel } from "@/lib/validations/onboarding";

export interface BrandFactRecord {
  id: string;
  category: string;
  key: string;
  value: string;
  sourceUrl: string | null;
  version: number;
  updatedAt: string;
  linkedDraftCount?: number;
}

export type ConsistencyStatus = "selaras" | "perlu_sinkron" | "belum_diisi";

export interface ConsistencyCheckItem {
  id: string;
  title: string;
  status: ConsistencyStatus;
  detail: string;
  actionHref: string;
  actionLabel: string;
}

export interface ChannelCopyTemplate {
  channel: string;
  label: string;
  recommendedMaxChars: number | null;
  text: string;
  notes: string;
}

function normalizePhoneDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) {
    return text;
  }
  return `${text.slice(0, Math.max(0, maxChars - 3)).trimEnd()}...`;
}

export function evaluateBrandConsistency(
  brand: AccessibleBrand,
  facts: BrandFactRecord[]
): ConsistencyCheckItem[] {
  const checks: ConsistencyCheckItem[] = [];

  const hasCoreProfile = Boolean(
    brand.name.trim() &&
      brand.bio?.trim() &&
      brand.industry &&
      brand.targetAudience?.trim()
  );
  checks.push({
    id: "profile_identity",
    title: "Identitas dan target klien perusahaan",
    status: hasCoreProfile ? "selaras" : "belum_diisi",
    detail: hasCoreProfile
      ? `Profil ${brand.name} (${getIndustryLabel(brand.industry)}) dan target klien sudah terisi lengkap.`
      : "Lengkapi nama perusahaan, industri, deskripsi, dan target klien ideal pada tab Profil brand.",
    actionHref: "/brand-hub/profile",
    actionLabel: "Buka Profil brand",
  });

  const hasVoiceAndColors = Boolean(
    brand.toneOfVoice?.trim() &&
      (brand.colors.primary || brand.colors.accent)
  );
  checks.push({
    id: "voice_visual",
    title: "Gaya bahasa dan warna identitas",
    status: hasVoiceAndColors ? "selaras" : "belum_diisi",
    detail: hasVoiceAndColors
      ? "Gaya bahasa komunikasi dan warna acuan sudah tercatat untuk menjaga nada konten."
      : "Tetapkan gaya bahasa dan warna identitas agar seluruh draf konten seragam.",
    actionHref: "/brand-hub/profile",
    actionLabel: "Atur Gaya Bahasa",
  });

  const hasOfferFact = facts.some(
    (fact) =>
      fact.category === "layanan" ||
      fact.category === "produk" ||
      fact.category === "harga"
  );
  checks.push({
    id: "offer_facts",
    title: "Fakta layanan, produk, atau harga",
    status: hasOfferFact ? "selaras" : "belum_diisi",
    detail: hasOfferFact
      ? `${facts.length} fakta tercatat sebagai acuan verifikasi klaim.`
      : "Tambahkan minimal satu fakta layanan atau harga agar klaim pada konten dapat diverifikasi.",
    actionHref: "/brand-hub/facts",
    actionLabel: "Kelola Fakta",
  });

  const emailFact = facts.find(
    (fact) =>
      fact.category === "kontak" &&
      (fact.key.includes("email") || fact.value.includes("@"))
  );
  if (!brand.businessEmail && !emailFact) {
    checks.push({
      id: "contact_email",
      title: "Keselarasan email bisnis",
      status: "belum_diisi",
      detail: "Email bisnis belum diisi di profil maupun di daftar fakta kontak.",
      actionHref: "/brand-hub/profile",
      actionLabel: "Isi Email Bisnis",
    });
  } else if (brand.businessEmail && emailFact) {
    const sameEmail =
      brand.businessEmail.trim().toLowerCase() ===
      emailFact.value.trim().toLowerCase();
    checks.push({
      id: "contact_email",
      title: "Keselarasan email bisnis",
      status: sameEmail ? "selaras" : "perlu_sinkron",
      detail: sameEmail
        ? `Email profil (${brand.businessEmail}) sama dengan fakta kontak (${emailFact.key}).`
        : `Email di profil (${brand.businessEmail}) berbeda dengan fakta ${emailFact.key} (${emailFact.value}).`,
      actionHref: sameEmail ? "/brand-hub/facts" : "/brand-hub/profile",
      actionLabel: sameEmail ? "Lihat Fakta" : "Samakan Email",
    });
  } else {
    checks.push({
      id: "contact_email",
      title: "Keselarasan email bisnis",
      status: "perlu_sinkron",
      detail: brand.businessEmail
        ? `Email profil (${brand.businessEmail}) belum dicatat sebagai fakta kontak di Brand Hub.`
        : `Fakta email (${emailFact?.value}) belum ditambahkan ke kolom email profil.`,
      actionHref: brand.businessEmail ? "/brand-hub/facts" : "/brand-hub/profile",
      actionLabel: "Sinkronkan Kontak",
    });
  }

  const phoneFact = facts.find(
    (fact) =>
      fact.category === "kontak" &&
      (fact.key.includes("phone") ||
        fact.key.includes("telepon") ||
        fact.key.includes("whatsapp") ||
        /\d{7,}/.test(fact.value))
  );
  if (!brand.businessPhone && !phoneFact) {
    checks.push({
      id: "contact_phone",
      title: "Keselarasan telepon atau WhatsApp",
      status: "belum_diisi",
      detail: "Nomor telepon atau WhatsApp bisnis belum tercatat.",
      actionHref: "/brand-hub/profile",
      actionLabel: "Isi Nomor Bisnis",
    });
  } else if (brand.businessPhone && phoneFact) {
    const samePhone =
      normalizePhoneDigits(brand.businessPhone) ===
      normalizePhoneDigits(phoneFact.value);
    checks.push({
      id: "contact_phone",
      title: "Keselarasan telepon atau WhatsApp",
      status: samePhone ? "selaras" : "perlu_sinkron",
      detail: samePhone
        ? `Nomor di profil (${brand.businessPhone}) selaras dengan fakta ${phoneFact.key}.`
        : `Nomor di profil (${brand.businessPhone}) berbeda dengan fakta ${phoneFact.key} (${phoneFact.value}).`,
      actionHref: samePhone ? "/brand-hub/facts" : "/brand-hub/profile",
      actionLabel: "Periksa Nomor",
    });
  } else {
    checks.push({
      id: "contact_phone",
      title: "Keselarasan telepon atau WhatsApp",
      status: "perlu_sinkron",
      detail: brand.businessPhone
        ? `Nomor ${brand.businessPhone} belum masuk daftar fakta kontak.`
        : `Fakta nomor (${phoneFact?.value}) belum disimpan pada profil utama.`,
      actionHref: brand.businessPhone ? "/brand-hub/facts" : "/brand-hub/profile",
      actionLabel: "Sinkronkan Nomor",
    });
  }

  const factsWithoutSource = facts.filter((fact) => !fact.sourceUrl?.trim());
  if (facts.length === 0) {
    checks.push({
      id: "source_urls",
      title: "Kelengkapan URL sumber fakta",
      status: "belum_diisi",
      detail: "Belum ada fakta yang dapat diperiksa URL sumbernya.",
      actionHref: "/brand-hub/facts",
      actionLabel: "Tambah Fakta",
    });
  } else if (factsWithoutSource.length === 0) {
    checks.push({
      id: "source_urls",
      title: "Kelengkapan URL sumber fakta",
      status: "selaras",
      detail: `Seluruh ${facts.length} fakta memiliki URL sumber acuan.`,
      actionHref: "/brand-hub/facts",
      actionLabel: "Lihat Sumber",
    });
  } else {
    checks.push({
      id: "source_urls",
      title: "Kelengkapan URL sumber fakta",
      status: "perlu_sinkron",
      detail: `${factsWithoutSource.length} dari ${facts.length} fakta belum memiliki URL sumber.`,
      actionHref: "/brand-hub/facts",
      actionLabel: "Lengkapi URL Sumber",
    });
  }

  return checks;
}

export function buildChannelCopyTemplates(
  brand: AccessibleBrand,
  facts: Array<Pick<BrandFactRecord, "category" | "value">>
): ChannelCopyTemplate[] {
  const channels =
    brand.primaryChannels.length > 0
      ? brand.primaryChannels
      : ["linkedin", "instagram", "whatsapp", "email"];

  const primaryService =
    facts.find((fact) => fact.category === "layanan" || fact.category === "produk")
      ?.value ?? "";
  const operationalHours =
    facts.find((fact) => fact.category === "operasional")?.value ?? "";

  const baseBio = brand.bio?.trim() || brand.name;
  const contactLine = [
    brand.businessEmail ? `Email: ${brand.businessEmail}` : null,
    brand.businessPhone ? `WhatsApp/Telp: ${brand.businessPhone}` : null,
    brand.websiteUrl ? `Web: ${brand.websiteUrl}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  return channels.map((channel) => {
    const label = getChannelLabel(channel);
    if (channel === "instagram") {
      const shortBody = [
        brand.name,
        baseBio,
        brand.location ? `Lokasi: ${brand.location}` : null,
      ]
        .filter(Boolean)
        .join(" | ");

      return {
        channel,
        label,
        recommendedMaxChars: 150,
        text: truncateText(shortBody, 150),
        notes:
          "Bio Instagram dibatasi 150 karakter. Cantumkan tautan situs di kolom tautan profil.",
      };
    }

    if (channel === "x") {
      const xBody = [
        `${brand.name}:`,
        baseBio,
        brand.websiteUrl ?? null,
      ]
        .filter(Boolean)
        .join(" ");

      return {
        channel,
        label,
        recommendedMaxChars: 160,
        text: truncateText(xBody, 160),
        notes: "Bio X dibatasi 160 karakter agar ringkas dan mudah dipindai.",
      };
    }

    if (channel === "whatsapp") {
      const waParts = [
        `${brand.name} (${getIndustryLabel(brand.industry)})`,
        baseBio,
        operationalHours ? `Jam operasional: ${operationalHours}` : null,
        brand.businessEmail ? `Email resmi: ${brand.businessEmail}` : null,
        brand.websiteUrl ? `Situs: ${brand.websiteUrl}` : null,
      ].filter(Boolean);

      return {
        channel,
        label,
        recommendedMaxChars: 512,
        text: waParts.join("\n"),
        notes:
          "Siap ditempel ke deskripsi profil WhatsApp Business agar konsisten dengan jam operasional Brand Hub.",
      };
    }

    if (channel === "email") {
      const sigParts = [
        brand.name,
        brand.location ? `${getIndustryLabel(brand.industry)} | ${brand.location}` : getIndustryLabel(brand.industry),
        contactLine || null,
      ].filter(Boolean);

      return {
        channel,
        label,
        recommendedMaxChars: null,
        text: sigParts.join("\n"),
        notes:
          "Tempel sebagai tanda tangan (signature) email outreach B2B agar identitas kontak seragam.",
      };
    }

    const linkedinParts = [
      baseBio,
      primaryService ? `Fokus layanan: ${primaryService}` : null,
      brand.targetAudience ? `Klien utama: ${brand.targetAudience}` : null,
      contactLine || null,
    ].filter(Boolean);

    return {
      channel,
      label,
      recommendedMaxChars: 2000,
      text: linkedinParts.join("\n\n"),
      notes:
        "Cocok untuk bagian Tentang (About) pada halaman perusahaan LinkedIn.",
    };
  });
}

export interface WhatsappProfileFields {
  about: string;
  description: string;
  email: string;
  address: string;
  websites: string[];
}

/** Brand Hub values cut to the WhatsApp Business profile limits. */
export function buildWhatsappProfile(
  brand: AccessibleBrand,
  facts: Array<Pick<BrandFactRecord, "category" | "value">>
): WhatsappProfileFields {
  const [template] = buildChannelCopyTemplates(
    { ...brand, primaryChannels: ["whatsapp"] },
    facts
  );
  const email = brand.businessEmail?.trim() ?? "";
  const website = brand.websiteUrl?.trim() ?? "";
  return {
    about: truncateText(brand.bio?.trim() || brand.name, 139),
    description: truncateText(template.text, 512),
    email: email.length <= 128 ? email : "",
    address: truncateText(brand.location?.trim() ?? "", 256),
    websites:
      /^https?:\/\//i.test(website) && website.length <= 256 ? [website] : [],
  };
}

export interface ProfileDifference {
  field: string;
  expected: string;
  actual: string;
}

/** Compares what a platform profile says with Brand Hub. Blank fields are skipped. */
export function compareChannelProfile(
  brand: Pick<
    AccessibleBrand,
    "name" | "bio" | "websiteUrl" | "businessEmail" | "businessPhone"
  >,
  profile: {
    displayName?: string;
    bio?: string;
    website?: string;
    email?: string;
    phone?: string;
  }
): ProfileDifference[] {
  const text = (value: string) =>
    value.toLowerCase().replace(/\s+/g, " ").trim();
  const url = (value: string) =>
    text(value)
      .replace(/^https?:\/\/(www\.)?/, "")
      .replace(/\/+$/, "");
  const phone = (value: string) =>
    normalizePhoneDigits(value).replace(/^0/, "62");

  const fields = [
    ["Nama", brand.name, profile.displayName, text],
    ["Bio", brand.bio, profile.bio, text],
    ["Situs", brand.websiteUrl, profile.website, url],
    ["Email", brand.businessEmail, profile.email, text],
    ["Telepon", brand.businessPhone, profile.phone, phone],
  ] as const;

  return fields.flatMap(([field, expected, actual, normalize]) =>
    expected && actual && normalize(expected) !== normalize(actual)
      ? [{ field, expected, actual }]
      : []
  );
}
