import { z } from "zod";

import {
  isValidHttpUrl,
  optionalEmailSchema,
  optionalHttpUrlSchema,
  optionalPhoneSchema,
} from "./onboarding";

export const createManualLeadSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(2, "Nama perusahaan minimal 2 karakter.")
    .max(120, "Nama perusahaan maksimal 120 karakter."),
  contactEmail: optionalEmailSchema,
  contactPhone: optionalPhoneSchema,
  sourceUrl: optionalHttpUrlSchema,
  notes: z.string().trim().max(400, "Catatan maksimal 400 karakter.").optional(),
});

export const csvImportSchema = z.object({
  csvText: z
    .string()
    .trim()
    .min(5, "Isi atau unggah file CSV terlebih dahulu.")
    .max(500_000, "Ukuran CSV maksimal 500 KB."),
});

export const scrapeLeadsSchema = z.object({
  urlsText: z
    .string()
    .trim()
    .min(8, "Masukkan minimal satu URL situs perusahaan.")
    .max(2000, "Daftar URL terlalu panjang."),
  icpKeywords: z
    .string()
    .trim()
    .max(200, "Kata kunci ICP maksimal 200 karakter.")
    .optional(),
});

export const discoverLeadsSchema = z.object({
  query: z
    .string()
    .trim()
    .min(5, "Jelaskan perusahaan yang dicari, minimal 5 karakter.")
    .max(200, "Pencarian maksimal 200 karakter."),
});

export const generateOutreachSchema = z.object({
  action: z.literal("generate"),
  channel: z.enum(["email", "whatsapp"]),
});

export const outreachDecisionSchema = z
  .object({
    action: z.enum(["approve_and_send", "edit_draft", "reject"]),
    approvalId: z.uuid("ID persetujuan tidak valid."),
    subject: z.string().trim().max(160).optional(),
    body: z
      .string()
      .trim()
      .min(5, "Isi draf outreach minimal 5 karakter.")
      .max(3000, "Isi draf outreach maksimal 3000 karakter.")
      .optional(),
    templateName: z.string().trim().min(2).max(100).optional(),
    endorseClaims: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.action === "edit_draft" && !data.body) {
      ctx.addIssue({
        code: "custom",
        path: ["body"],
        message: "Isi draf wajib diisi saat menyunting.",
      });
    }
  });

export const leadOutreachRequestSchema = z.union([
  generateOutreachSchema,
  outreachDecisionSchema,
]);

export function parseTargetUrlsInput(raw: string): {
  validUrls: string[];
  invalidEntries: Array<{ input: string; reason: string }>;
} {
  const lines = raw
    .split(/[\r\n,;]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const unique = Array.from(new Set(lines)).slice(0, 5);
  const validUrls: string[] = [];
  const invalidEntries: Array<{ input: string; reason: string }> = [];

  for (const entry of unique) {
    if (!isValidHttpUrl(entry)) {
      invalidEntries.push({
        input: entry,
        reason: "URL harus diawali http:// atau https:// dan berformat valid.",
      });
    } else {
      validUrls.push(entry);
    }
  }

  return { validUrls, invalidEntries };
}

export type CreateManualLeadInput = z.infer<typeof createManualLeadSchema>;
export type CsvImportInput = z.infer<typeof csvImportSchema>;
export type ScrapeLeadsInput = z.infer<typeof scrapeLeadsSchema>;
export type LeadOutreachRequestInput = z.infer<typeof leadOutreachRequestSchema>;

