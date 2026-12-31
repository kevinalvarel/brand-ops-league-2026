import { pgEnum } from "drizzle-orm/pg-core";

export const claimStatusEnum = pgEnum("claim_status", [
  "bersumber",
  "kedaluwarsa",
  "tanpa_sumber",
]);

export const approvalStatusEnum = pgEnum("approval_status", [
  "pending",
  "approved",
  "rejected",
]);

export const draftStatusEnum = pgEnum("draft_status", [
  "draft",
  "on_hold",
  "ready",
  "scheduled",
  "published",
]);

export const publishJobStatusEnum = pgEnum("publish_job_status", [
  "queued",
  "processing",
  "published",
  "failed",
]);

export const channelTypeEnum = pgEnum("channel_type", [
  "email",
  "whatsapp",
  "linkedin",
  "instagram",
  "x",
]);

export const messageDirectionEnum = pgEnum("message_direction", [
  "inbound",
  "outbound",
]);

export const deliveryStatusEnum = pgEnum("delivery_status", [
  "pending",
  "sent",
  "simulated",
  "failed",
]);

export const riskLevelEnum = pgEnum("risk_level", [
  "aman",
  "sensitif",
  "berisiko",
]);

export const dealStatusEnum = pgEnum("deal_status", ["open", "won", "lost"]);

