import { z } from "zod";

/** Subset of the WhatsApp Cloud API `messages` webhook that BrandOps consumes. */
export const metaWhatsappPayloadSchema = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            metadata: z.object({ phone_number_id: z.string() }),
            contacts: z
              .array(
                z.object({
                  wa_id: z.string().optional(),
                  profile: z.object({ name: z.string().optional() }).optional(),
                }),
              )
              .optional(),
            messages: z
              .array(
                z.object({
                  from: z.string(),
                  id: z.string(),
                  timestamp: z.string().optional(),
                  type: z.string(),
                  text: z.object({ body: z.string() }).optional(),
                }),
              )
              .optional(),
            statuses: z
              .array(
                z.object({
                  id: z.string(),
                  status: z.string(),
                  errors: z
                    .array(z.object({ title: z.string().optional() }))
                    .optional(),
                }),
              )
              .optional(),
          }),
        }),
      ),
    }),
  ),
});

export interface MetaInboundMessage {
  phoneNumberId: string;
  messageId: string;
  fromPhone: string;
  senderName?: string;
  body: string;
  inboundAt: Date;
}

export interface MetaDeliveryFailure {
  externalId: string;
  error: string;
}

export function parseMetaWhatsapp(
  payload: z.infer<typeof metaWhatsappPayloadSchema>,
): { messages: MetaInboundMessage[]; failures: MetaDeliveryFailure[] } {
  const messages: MetaInboundMessage[] = [];
  const failures: MetaDeliveryFailure[] = [];

  for (const change of payload.entry.flatMap((entry) => entry.changes)) {
    const { value } = change;
    for (const item of value.messages ?? []) {
      const seconds = Number(item.timestamp);
      const name = value.contacts?.find((c) => c.wa_id === item.from)?.profile
        ?.name;
      messages.push({
        phoneNumberId: value.metadata.phone_number_id,
        messageId: item.id,
        fromPhone: `+${item.from.replace(/\D/g, "")}`,
        senderName: name?.slice(0, 120),
        body:
          item.text?.body.slice(0, 2000) ??
          `[Pesan ${item.type} tanpa teks. Buka WhatsApp untuk melihatnya.]`,
        inboundAt: seconds > 0 ? new Date(seconds * 1000) : new Date(),
      });
    }
    for (const status of value.statuses ?? []) {
      if (status.status === "failed") {
        failures.push({
          externalId: status.id,
          error: status.errors?.[0]?.title ?? "WhatsApp gagal mengantar pesan.",
        });
      }
    }
  }

  return { messages, failures };
}
