import { z } from "zod";

import { optionalEmailSchema, optionalPhoneSchema } from "./onboarding";

export const inquirySchema = z
  .object({
    code: z.string().trim().min(3).max(64),
    name: z
      .string()
      .trim()
      .min(2, "Nama atau perusahaan minimal 2 karakter.")
      .max(100, "Maksimal 100 karakter."),
    email: optionalEmailSchema,
    phone: optionalPhoneSchema,
    message: z
      .string()
      .trim()
      .min(5, "Pesan minimal 5 karakter.")
      .max(1000, "Pesan maksimal 1000 karakter."),
    consent: z.literal(true, {
      message: "Centang persetujuan agar kami boleh menghubungi Anda.",
    }),
    // Honeypot: hidden from people, filled by naive bots.
    company_url: z.string().max(200).optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.email && !data.phone) {
      ctx.addIssue({
        code: "custom",
        path: ["email"],
        message: "Isi email atau nomor WhatsApp.",
      });
    }
  });

export type InquiryInput = z.infer<typeof inquirySchema>;
