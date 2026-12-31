import { z } from "zod";

export const approvalDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  editedBody: z
    .string()
    .trim()
    .min(2, "Teks suntingan minimal 2 karakter.")
    .max(3000, "Teks suntingan maksimal 3000 karakter.")
    .optional(),
  editedSubject: z.string().trim().max(160).optional(),
  templateName: z.string().trim().min(2).max(100).optional(),
  endorseClaims: z.boolean().optional(),
  reason: z.string().trim().max(300).optional(),
});

export type ApprovalDecisionInput = z.infer<typeof approvalDecisionSchema>;

export function getApprovalActionLabel(actionType: string): string {
  switch (actionType) {
    case "publish_post":
      return "Publikasi Konten";
    case "review_outdated_claims":
      return "Klaim Kedaluwarsa";
    case "send_message":
      return "Balasan Inbox";
    case "send_outreach":
      return "Outreach Prospek";
    case "plan_campaign":
      return "Rencana Kampanye";
    default:
      return actionType;
  }
}

export function getApprovalSourceHref(actionType: string): string {
  switch (actionType) {
    case "publish_post":
    case "review_outdated_claims":
      return "/studio/claims";
    case "send_message":
      return "/inbox";
    case "send_outreach":
      return "/leads";
    case "plan_campaign":
      return "/campaigns/plan";
    default:
      return "/dashboard";
  }
}

