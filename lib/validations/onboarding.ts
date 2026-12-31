import { z } from "zod";

export const COMPANY_INDUSTRIES = [
  { value: "logistik_distribusi", label: "Logistik & Distribusi" },
  { value: "agensi_pemasaran", label: "Agensi Pemasaran & Kreatif" },
  { value: "saas_teknologi", label: "SaaS & Layanan Teknologi" },
  { value: "manufaktur", label: "Manufaktur & Pemasok Industri" },
  { value: "konsultan_b2b", label: "Konsultan Bisnis & Profesional" },
  { value: "fmcg_supplier", label: "Distributor & Pemasok FMCG" },
  { value: "properti_konstruksi", label: "Properti, Konstruksi & Material" },
  { value: "kesehatan_klinik", label: "Kesehatan, Klinik & Farmasi B2B" },
  { value: "lainnya", label: "Jasa atau Industri B2B Lainnya" },
] as const;

export const COMPANY_INDUSTRY_VALUES = [
  "logistik_distribusi",
  "agensi_pemasaran",
  "saas_teknologi",
  "manufaktur",
  "konsultan_b2b",
  "fmcg_supplier",
  "properti_konstruksi",
  "kesehatan_klinik",
  "lainnya",
] as const;

export type CompanyIndustryValue = (typeof COMPANY_INDUSTRY_VALUES)[number];

export const COMPANY_SIZES = [
  { value: "1-10", label: "1 sampai 10 orang", description: "Tim inti / usaha rintisan" },
  { value: "11-50", label: "11 sampai 50 orang", description: "Usaha kecil dan menengah" },
  { value: "51-200", label: "51 sampai 200 orang", description: "Perusahaan berkembang" },
  { value: "200+", label: "Lebih dari 200 orang", description: "Operasional skala besar" },
] as const;

export const COMPANY_SIZE_VALUES = ["1-10", "11-50", "51-200", "200+"] as const;
export type CompanySizeValue = (typeof COMPANY_SIZE_VALUES)[number];

export const PRIMARY_CHANNELS = [
  {
    value: "linkedin",
    label: "LinkedIn",
    oauthLabel: "LinkedIn OAuth",
    oauthProviders: ["linkedin"] as const,
    description: "Konten B2B dan jejaring pengambil keputusan",
  },
  {
    value: "instagram",
    label: "Instagram",
    oauthLabel: "Instagram Graph",
    oauthProviders: ["instagram"] as const,
    description: "Edukasi visual dan katalog singkat",
  },
  {
    value: "email",
    label: "Email (Google)",
    oauthLabel: "Google OAuth",
    oauthProviders: ["google", "email"] as const,
    description: "Penawaran resmi dan outreach B2B lewat akun Google",
  },
  {
    value: "whatsapp",
    label: "WhatsApp Business",
    oauthLabel: "Meta OAuth (WhatsApp Business Platform resmi)",
    oauthProviders: ["whatsapp"] as const,
    description: "Balas cepat FAQ dan tindak lanjut prospek",
  },
] as const;

export const PRIMARY_CHANNEL_VALUES = [
  "linkedin",
  "instagram",
  "whatsapp",
  "email",
  "x",
] as const;

export type PrimaryChannelValue = (typeof PRIMARY_CHANNEL_VALUES)[number];

export const FACT_CATEGORIES = [
  { value: "layanan", label: "Layanan" },
  { value: "harga", label: "Harga & Paket" },
  { value: "produk", label: "Produk" },
  { value: "operasional", label: "Jam & Operasional" },
  { value: "faq", label: "FAQ" },
  { value: "kontak", label: "Kontak Resmi" },
  { value: "fasilitas", label: "Fasilitas & Cakupan" },
] as const;

export const FACT_CATEGORY_VALUES = [
  "layanan",
  "harga",
  "produk",
  "operasional",
  "faq",
  "kontak",
  "fasilitas",
] as const;

export type FactCategoryValue = (typeof FACT_CATEGORY_VALUES)[number];

export const TONE_PRESETS = [
  {
    id: "lugas_data",
    label: "Lugas dan berbasis data",
    text: "Lugas, berbasis data operasional, ramah bisnis B2B, menghindari janji berlebihan.",
  },
  {
    id: "konsultatif",
    label: "Ramah dan konsultatif",
    text: "Ramah, solutif, menjelaskan manfaat teknis dengan bahasa sederhana yang mudah dipahami klien B2B.",
  },
  {
    id: "formal_korporat",
    label: "Formal korporat",
    text: "Profesional, formal, terstruktur, mengutamakan kejelasan spesifikasi dan kepatuhan layanan.",
  },
  {
    id: "ringkas_edukatif",
    label: "Ringkas dan edukatif",
    text: "Singkat, padat, fokus pada studi kasus nyata dan angka operasional yang dapat diverifikasi.",
  },
] as const;

export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export const optionalHttpUrlSchema = z
  .string()
  .trim()
  .max(300, "URL maksimal 300 karakter.")
  .refine(
    (value) => value === "" || isValidHttpUrl(value),
    "Masukkan URL lengkap yang diawali http:// atau https://."
  );

export const optionalEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(160, "Email maksimal 160 karakter.")
  .refine(
    (value) => value === "" || z.email().safeParse(value).success,
    "Masukkan alamat email bisnis yang valid."
  );

export const optionalPhoneSchema = z
  .string()
  .trim()
  .max(24, "Nomor telepon maksimal 24 karakter.")
  .refine(
    (value) =>
      value === "" ||
      (value.length >= 8 && /^[+\d\s()-]+$/.test(value)),
    "Masukkan nomor telepon atau WhatsApp yang valid (8 sampai 24 karakter)."
  );

export const optionalHexColorSchema = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || /^#[0-9a-fA-F]{6}$/.test(value),
    "Gunakan format kode hex 6 digit, misalnya #171717."
  );

export const additionalFactItemSchema = z.object({
  category: z.enum(FACT_CATEGORY_VALUES, {
    message: "Pilih kategori fakta yang valid.",
  }),
  key: z
    .string()
    .trim()
    .min(2, "Label kunci fakta minimal 2 karakter.")
    .max(60, "Label kunci fakta maksimal 60 karakter."),
  value: z
    .string()
    .trim()
    .min(3, "Isi fakta minimal 3 karakter.")
    .max(500, "Isi fakta maksimal 500 karakter."),
});

export const onboardingStep1Schema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama perusahaan minimal 2 karakter.")
    .max(100, "Nama perusahaan maksimal 100 karakter."),
  industry: z.enum(COMPANY_INDUSTRY_VALUES, {
    message: "Pilih bidang industri perusahaan.",
  }),
  companySize: z.enum(COMPANY_SIZE_VALUES, {
    message: "Pilih skala jumlah tim.",
  }),
  websiteUrl: optionalHttpUrlSchema,
  location: z
    .string()
    .trim()
    .max(120, "Lokasi maksimal 120 karakter."),
  bio: z
    .string()
    .trim()
    .min(10, "Deskripsi singkat perusahaan minimal 10 karakter.")
    .max(600, "Deskripsi perusahaan maksimal 600 karakter."),
});

export const onboardingStep2Schema = z.object({
  targetAudience: z
    .string()
    .trim()
    .min(5, "Target klien ideal minimal 5 karakter.")
    .max(400, "Target klien ideal maksimal 400 karakter."),
  primaryProduct: z
    .string()
    .trim()
    .min(5, "Ringkasan produk atau layanan utama minimal 5 karakter.")
    .max(400, "Ringkasan produk atau layanan maksimal 400 karakter."),
  pricingInfo: z
    .string()
    .trim()
    .max(400, "Informasi harga maksimal 400 karakter."),
  operationalHours: z
    .string()
    .trim()
    .max(300, "Jam operasional maksimal 300 karakter."),
  additionalFacts: z
    .array(additionalFactItemSchema)
    .max(5, "Maksimal 5 fakta tambahan saat onboarding."),
});

export const onboardingStep3Schema = z.object({
  toneOfVoice: z
    .string()
    .trim()
    .min(5, "Gaya bahasa komunikasi minimal 5 karakter.")
    .max(300, "Gaya bahasa maksimal 300 karakter."),
  primaryColor: optionalHexColorSchema,
  accentColor: optionalHexColorSchema,
  primaryChannels: z
    .array(z.enum(PRIMARY_CHANNEL_VALUES))
    .min(1, "Pilih minimal satu kanal komunikasi utama."),
  businessEmail: optionalEmailSchema,
  businessPhone: optionalPhoneSchema,
});

export const onboardingSchema = onboardingStep1Schema
  .merge(onboardingStep2Schema)
  .merge(onboardingStep3Schema)
  .extend({ approveAutoReply: z.boolean().optional() });

export type OnboardingInput = z.infer<typeof onboardingSchema>;
export type AdditionalFactInput = z.infer<typeof additionalFactItemSchema>;

export function slugifyFactKey(rawKey: string): string {
  const normalized = rawKey
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  return normalized.slice(0, 60) || "fakta_perusahaan";
}

export function getIndustryLabel(value: string | null | undefined): string {
  if (!value) {
    return "Belum diisi";
  }
  return (
    COMPANY_INDUSTRIES.find((item) => item.value === value)?.label ?? value
  );
}

export function getCompanySizeLabel(value: string | null | undefined): string {
  if (!value) {
    return "Belum diisi";
  }
  return COMPANY_SIZES.find((item) => item.value === value)?.label ?? value;
}

export function getChannelLabel(value: string): string {
  if (value === "x") {
    return "X (Twitter)";
  }
  return (
    PRIMARY_CHANNELS.find((item) => item.value === value)?.label ?? value
  );
}

export function getFactCategoryLabel(value: string): string {
  return (
    FACT_CATEGORIES.find((item) => item.value === value)?.label ?? value
  );
}

export const EMPTY_ONBOARDING_VALUES: OnboardingInput = {
  name: "",
  industry: "logistik_distribusi",
  companySize: "11-50",
  websiteUrl: "",
  location: "",
  bio: "",
  targetAudience: "",
  primaryProduct: "",
  pricingInfo: "",
  operationalHours: "",
  additionalFacts: [],
  toneOfVoice: TONE_PRESETS[0].text,
  primaryColor: "#171717",
  accentColor: "#b91c1c",
  primaryChannels: ["linkedin", "whatsapp"],
  businessEmail: "",
  businessPhone: "",
};

export const SYNTHETIC_ONBOARDING_PRESET: OnboardingInput = {
  name: "NusaLogistik B2B",
  industry: "logistik_distribusi",
  companySize: "11-50",
  websiteUrl: "https://contoh.nusalogistik.invalid",
  location: "Bekasi, Jawa Barat",
  bio: "Layanan distribusi kargo dan pergudangan B2B antar-kota untuk distributor FMCG dan manufaktur ringan di Indonesia. (Data sintetis demo)",
  targetAudience:
    "Distributor FMCG dan manufaktur ringan skala menengah di koridor Jakarta, Bandung, Semarang, dan Surabaya.",
  primaryProduct:
    "Pengiriman pallet antar-kota koridor Jawa dengan estimasi tiba 24 sampai 48 jam kerja serta dukungan 4 gudang konsolidasi.",
  pricingInfo:
    "Rp 4.200/kg untuk pengiriman pallet minimal 250 kg rute Jawa.",
  operationalHours:
    "Senin sampai Sabtu, 08.00 sampai 18.00 WIB. Jadwal muat darurat tersedia lewat perjanjian.",
  additionalFacts: [
    {
      category: "faq",
      key: "asuransi_muatan",
      value:
        "Tersedia opsi asuransi kargo tambahan 0,2% dari nilai barang yang dideklarasikan.",
    },
    {
      category: "fasilitas",
      key: "cakupan_gudang",
      value: "4 gudang konsolidasi di Bekasi, Bandung, Semarang, dan Sidoarjo.",
    },
  ],
  toneOfVoice:
    "Lugas, berbasis data operasional, ramah bisnis B2B, menghindari janji berlebihan.",
  primaryColor: "#171717",
  accentColor: "#b91c1c",
  primaryChannels: ["linkedin", "instagram", "whatsapp", "email"],
  businessEmail: "halo@contoh-nusalogistik.invalid",
  businessPhone: "+622150000100",
};

