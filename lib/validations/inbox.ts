import { z } from "zod";

export const INBOX_ACTIONS = [
  "approve_and_send",
  "edit_draft",
  "escalate",
  "toggle_opt_out",
  "toggle_automation",
  "send_manual_reply",
  "schedule_follow_up",
  "cancel_follow_up",
] as const;

export const inboxDecisionSchema = z
  .object({
    action: z.enum(INBOX_ACTIONS),
    approvalId: z.uuid("ID persetujuan tidak valid.").optional(),
    body: z
      .string()
      .trim()
      .min(2, "Isi balasan minimal 2 karakter.")
      .max(2000, "Isi balasan maksimal 2000 karakter.")
      .optional(),
    sendAt: z.iso.datetime("Waktu kirim tidak valid.").optional(),
    followUpId: z.uuid("ID follow-up tidak valid.").optional(),
    optOut: z.boolean().optional(),
    automationEnabled: z.boolean().optional(),
    endorseClaims: z.boolean().optional(),
    templateName: z
      .string()
      .trim()
      .min(2, "Nama template minimal 2 karakter.")
      .max(100, "Nama template maksimal 100 karakter.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.action === "approve_and_send" && !data.approvalId) {
      ctx.addIssue({
        code: "custom",
        path: ["approvalId"],
        message: "ID draf persetujuan wajib disertakan.",
      });
    }
    if (data.action === "edit_draft" && (!data.approvalId || !data.body)) {
      ctx.addIssue({
        code: "custom",
        path: ["body"],
        message: "Teks suntingan dan ID draf wajib diisi.",
      });
    }
    if (data.action === "schedule_follow_up" && (!data.body || !data.sendAt)) {
      ctx.addIssue({
        code: "custom",
        path: ["body"],
        message: "Isi pesan dan waktu kirim wajib diisi.",
      });
    }
    if (data.action === "cancel_follow_up" && !data.followUpId) {
      ctx.addIssue({
        code: "custom",
        path: ["followUpId"],
        message: "ID follow-up wajib disertakan.",
      });
    }
    if (data.action === "send_manual_reply" && !data.body) {
      ctx.addIssue({
        code: "custom",
        path: ["body"],
        message: "Tulis balasan sebelum mengirim.",
      });
    }
  });

export const simulateInboundSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(2, "Nama perusahaan minimal 2 karakter.")
    .max(100, "Nama perusahaan maksimal 100 karakter."),
  channel: z.enum(["whatsapp", "email"]),
  message: z
    .string()
    .trim()
    .min(2, "Isi pesan simulasi minimal 2 karakter.")
    .max(1000, "Isi pesan maksimal 1000 karakter."),
  presetTier: z.enum(["auto", "aman", "sensitif", "berisiko"]),
});

export type InboxDecisionInput = z.infer<typeof inboxDecisionSchema>;
export type SimulateInboundInput = z.infer<typeof simulateInboundSchema>;

export interface BrandFactSummary {
  id: string;
  category: string;
  key: string;
  value: string;
  version: number;
}

export interface WhatsappWindowStatus {
  active: boolean;
  remainingHours: number;
}

export function computeWhatsappWindow(
  lastInboundAt: Date | string | null,
  now: Date = new Date()
): WhatsappWindowStatus {
  if (!lastInboundAt) {
    return { active: false, remainingHours: 0 };
  }
  const inboundDate =
    typeof lastInboundAt === "string" ? new Date(lastInboundAt) : lastInboundAt;
  const elapsedMs = now.getTime() - inboundDate.getTime();
  const windowMs = 24 * 60 * 60 * 1000;
  if (elapsedMs < 0) {
    return { active: true, remainingHours: 24 };
  }
  if (elapsedMs >= windowMs) {
    return { active: false, remainingHours: 0 };
  }
  const remainingHours = Math.max(
    1,
    Math.ceil((windowMs - elapsedMs) / (60 * 60 * 1000))
  );
  return { active: true, remainingHours };
}

export interface ClassifiedInboundResult {
  riskLevel: "aman" | "sensitif" | "berisiko";
  draftBody: string | null;
  citedFacts: BrandFactSummary[];
}

export function classifyInboundMessage(
  messageText: string,
  facts: BrandFactSummary[],
  presetTier: "auto" | "aman" | "sensitif" | "berisiko" = "auto"
): ClassifiedInboundResult {
  const lower = messageText.toLowerCase();

  const resolvedTier: "aman" | "sensitif" | "berisiko" =
    presetTier !== "auto"
      ? presetTier
      : /(komplain|keluhan|terlambat|rusak|hilang|rugi|ganti rugi|refund|batal|hukum|somasi|kecewa|penipuan|lapor|ekspor|impor|bea cukai)/.test(
            lower
          )
        ? "berisiko"
        : /asuransi/.test(lower) && !/(diskon|kontrak|penawaran|meeting|rapat)/.test(lower)
          ? "aman"
          : /(harga|tarif|diskon|potongan|kontrak|penawaran|biaya|jadwal|meeting|rapat|ton|proposal|tender|termin)/.test(
                lower
              )
            ? "sensitif"
            : "aman";

  if (resolvedTier === "berisiko") {
    return {
      riskLevel: "berisiko",
      draftBody: null,
      citedFacts: [],
    };
  }

  if (resolvedTier === "sensitif") {
    const pricingFact =
      facts.find(
        (f) =>
          f.category === "harga" ||
          f.key.includes("diskon") ||
          f.key.includes("harga")
      ) ??
      facts.find((f) => f.category === "layanan") ??
      facts[0];

    const draftBody = pricingFact
      ? `Terima kasih telah menghubungi kami. Berdasarkan data resmi kami (${pricingFact.value}), tim kami siap menyiapkan penawaran dan menjadwalkan diskusi singkat sesuai kebutuhan Anda.`
      : "Terima kasih atas permintaan penawaran Anda. Mohon izinkan tim kami meninjau kebutuhan spesifik Anda dan mengirimkan rincian resmi segera.";

    return {
      riskLevel: "sensitif",
      draftBody,
      citedFacts: pricingFact ? [pricingFact] : [],
    };
  }

  const safeFact =
    (/(jam|operasional|buka|tutup|hari)/.test(lower)
      ? facts.find((f) => f.category === "operasional")
      : /(asuransi|faq|syarat)/.test(lower)
        ? facts.find((f) => f.category === "faq")
        : /(gudang|lokasi|cakupan)/.test(lower)
          ? facts.find((f) => f.category === "fasilitas")
          : null) ??
    facts.find(
      (f) =>
        f.category === "operasional" ||
        f.category === "faq" ||
        f.category === "layanan"
    ) ??
    facts[0];

  const draftBody = safeFact
    ? `Halo. ${safeFact.value}`
    : "Halo. Terima kasih atas pesan Anda. Tim kami akan segera menindaklanjuti pertanyaan Anda.";

  return {
    riskLevel: "aman",
    draftBody,
    citedFacts: safeFact ? [safeFact] : [],
  };
}

