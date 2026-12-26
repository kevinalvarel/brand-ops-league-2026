import { z } from "zod";

export const crisisToggleSchema = z.object({
  automationPaused: z.boolean(),
  reason: z.string().trim().max(300).optional(),
});

export const revokeOAuthTokenSchema = z.object({
  tokenId: z.uuid("ID token tidak valid."),
});

export type CrisisToggleInput = z.infer<typeof crisisToggleSchema>;
export type RevokeOAuthTokenInput = z.infer<typeof revokeOAuthTokenSchema>;

