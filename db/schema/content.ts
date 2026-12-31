import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { brandFacts, brands } from "./brands";
import {
  approvalStatusEnum,
  channelTypeEnum,
  claimStatusEnum,
  draftStatusEnum,
  publishJobStatusEnum,
} from "./enums";

export interface VideoJob {
  id: string;
  status: "processing" | "completed" | "failed" | "storyboard";
  model: string;
  aspectRatio: "16:9" | "9:16";
  createdAt: string;
  uri?: string;
  storyboard?: string[];
  error?: string;
}

export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    prompt: text("prompt").notNull(),
    planJson: jsonb("plan_json").$type<Record<string, unknown>>().default({}).notNull(),
    status: text("status").default("draft").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("campaigns_brand_id_idx").on(table.brandId)]
);

export const contentDrafts = pgTable(
  "content_drafts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    campaignId: uuid("campaign_id").references(() => campaigns.id, {
      onDelete: "set null",
    }),
    channel: channelTypeEnum("channel").notNull(),
    caption: text("caption").notNull(),
    mediaJobId: text("media_job_id"),
    mediaUrl: text("media_url"),
    videoJob: jsonb("video_job").$type<VideoJob>(),
    status: draftStatusEnum("status").default("draft").notNull(),
    claimStatus: claimStatusEnum("claim_status").default("tanpa_sumber").notNull(),
    approvalStatus: approvalStatusEnum("approval_status")
      .default("pending")
      .notNull(),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("content_drafts_brand_id_idx").on(table.brandId),
    index("content_drafts_campaign_id_idx").on(table.campaignId),
  ]
);

export const draftFactLinks = pgTable(
  "draft_fact_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    draftId: uuid("draft_id")
      .notNull()
      .references(() => contentDrafts.id, { onDelete: "cascade" }),
    factId: uuid("fact_id").references(() => brandFacts.id, {
      onDelete: "set null",
    }),
    factVersionUsed: integer("fact_version_used").notNull(),
    claimText: text("claim_text").notNull(),
    status: claimStatusEnum("status").default("bersumber").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("draft_fact_links_fact_version_idx").on(
      table.factId,
      table.factVersionUsed
    ),
    index("draft_fact_links_draft_id_idx").on(table.draftId),
  ]
);

export const publishJobs = pgTable(
  "publish_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    draftId: uuid("draft_id")
      .notNull()
      .references(() => contentDrafts.id, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key").notNull(),
    status: publishJobStatusEnum("status").default("queued").notNull(),
    retryCount: integer("retry_count").default(0).notNull(),
    externalPostId: text("external_post_id"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("publish_jobs_idempotency_key_unique_idx").on(
      table.idempotencyKey
    ),
    index("publish_jobs_brand_id_idx").on(table.brandId),
  ]
);

