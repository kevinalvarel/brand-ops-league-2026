import { z } from "zod";

import {
  COMPANY_INDUSTRY_VALUES,
  COMPANY_SIZE_VALUES,
  FACT_CATEGORY_VALUES,
  PRIMARY_CHANNEL_VALUES,
  optionalEmailSchema,
  optionalHexColorSchema,
  optionalHttpUrlSchema,
  optionalPhoneSchema,
} from "./onboarding";

export const crisisToggleSchema = z.object({
  automationPaused: z.boolean(),
  reason: z.string().trim().max(300).optional(),
});

export const revokeOAuthTokenSchema = z.object({
  tokenId: z.uuid("ID token tidak valid."),
});

export const OAUTH_PROVIDERS = [
  { value: "linkedin", label: "LinkedIn OAuth" },
  { value: "instagram", label: "Instagram Graph" },
  { value: "google", label: "Google OAuth" },
  {
    value: "whatsapp",
    label: "Meta OAuth (WhatsApp Business Platform resmi)",
  },
  { value: "x", label: "X (Twitter)" },
  { value: "email", label: "Email Provider" },
] as const;

export const OAUTH_PROVIDER_VALUES = [
  "linkedin",
  "instagram",
  "google",
  "whatsapp",
  "x",
  "email",
] as const;

export const connectOAuthTokenSchema = z.object({
  provider: z.enum(OAUTH_PROVIDER_VALUES, {
    message: "Pilih penyedia kanal yang valid.",
  }),
  accountLabel: z
    .string()
    .trim()
    .min(2, "Label akun minimal 2 karakter.")
    .max(100, "Label akun maksimal 100 karakter."),
  accessToken: z
    .string()
    .trim()
    .max(500, "Token maksimal 500 karakter."),
  refreshToken: z
    .string()
    .trim()
    .max(500, "Refresh token maksimal 500 karakter."),
});

export type ConnectOAuthTokenInput = z.infer<typeof connectOAuthTokenSchema>;

export const brandProfileUpdateSchema = z.object({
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
  location: z.string().trim().max(120, "Lokasi maksimal 120 karakter."),
  bio: z
    .string()
    .trim()
    .min(10, "Deskripsi perusahaan minimal 10 karakter.")
    .max(600, "Deskripsi perusahaan maksimal 600 karakter."),
  targetAudience: z
    .string()
    .trim()
    .min(5, "Target klien ideal minimal 5 karakter.")
    .max(400, "Target klien ideal maksimal 400 karakter."),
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

export const createBrandFactSchema = z.object({
  category: z.enum(FACT_CATEGORY_VALUES, {
    message: "Pilih kategori fakta yang valid.",
  }),
  key: z
    .string()
    .trim()
    .min(2, "Kunci fakta minimal 2 karakter.")
    .max(60, "Kunci fakta maksimal 60 karakter."),
  value: z
    .string()
    .trim()
    .min(3, "Isi fakta minimal 3 karakter.")
    .max(800, "Isi fakta maksimal 800 karakter."),
  sourceUrl: optionalHttpUrlSchema,
});

export const updateBrandFactSchema = createBrandFactSchema;

export type CrisisToggleInput = z.infer<typeof crisisToggleSchema>;
export type RevokeOAuthTokenInput = z.infer<typeof revokeOAuthTokenSchema>;
export type BrandProfileUpdateInput = z.infer<typeof brandProfileUpdateSchema>;
export type CreateBrandFactInput = z.infer<typeof createBrandFactSchema>;
export type UpdateBrandFactInput = z.infer<typeof updateBrandFactSchema>;
