import { z } from "zod";

export const messagingCredentialSchema = z
  .object({
    channel: z.enum(["whatsapp", "email"]),
    externalId: z.string().trim().min(3, "Isian terlalu pendek.").max(160),
    accessToken: z
      .string()
      .trim()
      .min(10, "Token atau API key terlalu pendek.")
      .max(500),
  })
  .superRefine((data, ctx) => {
    const valid =
      data.channel === "whatsapp"
        ? /^\d{6,20}$/.test(data.externalId)
        : /^([^<>@\s]+@[^<>@\s]+|[^<>]+<[^<>@\s]+@[^<>@\s]+>)$/.test(
            data.externalId,
          );
    if (!valid) {
      ctx.addIssue({
        code: "custom",
        path: ["externalId"],
        message:
          data.channel === "whatsapp"
            ? "Phone Number ID hanya berisi angka."
            : "Isi alamat pengirim, contoh: Nama <halo@domain.com>.",
      });
    }
  });

export const autoReplyConsentSchema = z.object({ approved: z.boolean() });

export type MessagingCredentialInput = z.infer<typeof messagingCredentialSchema>;
