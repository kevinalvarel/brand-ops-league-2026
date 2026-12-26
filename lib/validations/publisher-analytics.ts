import { z } from "zod";

export const publishDraftSchema = z.object({
  draftId: z.uuid("ID draf tidak valid."),
  mode: z.enum(["now", "schedule"]),
  scheduledAt: z.string().trim().optional(),
});

export const retryPublishJobSchema = z.object({
  jobId: z.uuid("ID job tidak valid."),
});

export const createDealSchema = z.object({
  leadId: z.uuid("Pilih prospek yang valid."),
  title: z
    .string()
    .trim()
    .min(3, "Judul transaksi minimal 3 karakter.")
    .max(160, "Judul transaksi maksimal 160 karakter."),
  valueAmount: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || (/^\d+(\.\d{1,2})?$/.test(v) && Number(v) >= 0),
      "Masukkan nilai nominal angka yang valid."
    ),
  status: z.enum(["open", "won", "lost"]),
});

export const updateDealStatusSchema = z.object({
  status: z.enum(["open", "won", "lost"]),
});

export type PublishDraftInput = z.infer<typeof publishDraftSchema>;
export type CreateDealInput = z.infer<typeof createDealSchema>;

export function buildPublishIdempotencyKey(draftId: string): string {
  return `publish:${draftId}`;
}

export function getPublishJobStatusLabel(status: string): string {
  switch (status) {
    case "queued":
      return "Dalam Antrean";
    case "processing":
      return "Memproses";
    case "published":
      return "Terbit";
    case "failed":
      return "Gagal";
    default:
      return status;
  }
}

export function getDealStatusLabel(status: string): string {
  switch (status) {
    case "won":
      return "Berhasil (Won)";
    case "lost":
      return "Gagal (Lost)";
    default:
      return "Terbuka (Open)";
  }
}

export function formatRupiahId(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return "Belum diisi";
  }
  const numeric = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(numeric)) {
    return "Belum diisi";
  }
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(numeric);
}

