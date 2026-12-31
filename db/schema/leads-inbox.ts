import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { brands } from "./brands";
import { contentDrafts } from "./content";
import {
  channelTypeEnum,
  dealStatusEnum,
  deliveryStatusEnum,
  messageDirectionEnum,
  riskLevelEnum,
} from "./enums";

export const attributionLinks = pgTable(
  "attribution_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    draftId: uuid("draft_id").references(() => contentDrafts.id, {
      onDelete: "set null",
    }),
    code: text("code").notNull(),
    targetUrl: text("target_url").notNull(),
    clicks: integer("clicks").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("attribution_links_code_unique_idx").on(table.code),
    index("attribution_links_brand_id_idx").on(table.brandId),
  ]
);

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    attributionLinkId: uuid("attribution_link_id").references(
      () => attributionLinks.id,
      { onDelete: "set null" }
    ),
    companyName: text("company_name").notNull(),
    contactEmail: text("contact_email"),
    contactPhone: text("contact_phone"),
    sourceUrl: text("source_url"),
    score: integer("score").default(0).notNull(),
    scoreReason: text("score_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("leads_brand_id_idx").on(table.brandId)]
);

export const deals = pgTable(
  "deals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    attributionLinkId: uuid("attribution_link_id").references(
      () => attributionLinks.id,
      { onDelete: "set null" }
    ),
    title: text("title").notNull(),
    valueAmount: numeric("value_amount", { precision: 14, scale: 2 }),
    status: dealStatusEnum("status").default("open").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("deals_brand_id_idx").on(table.brandId),
    index("deals_lead_id_idx").on(table.leadId),
  ]
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    leadId: uuid("lead_id").references(() => leads.id, {
      onDelete: "set null",
    }),
    channel: channelTypeEnum("channel").notNull(),
    optOut: boolean("opt_out").default(false).notNull(),
    automationEnabled: boolean("automation_enabled").default(true).notNull(),
    escalatedToHuman: boolean("escalated_to_human").default(false).notNull(),
    lastInboundAt: timestamp("last_inbound_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("conversations_brand_id_idx").on(table.brandId)]
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    direction: messageDirectionEnum("direction").notNull(),
    body: text("body").notNull(),
    riskLevel: riskLevelEnum("risk_level"),
    factIds: jsonb("fact_ids").$type<string[]>().default([]).notNull(),
    subject: text("subject"),
    templateName: text("template_name"),
    deliveryStatus: deliveryStatusEnum("delivery_status"),
    deliveryError: text("delivery_error"),
    externalId: text("external_id"),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("messages_idempotency_key_unique_idx").on(table.idempotencyKey),
    index("messages_conversation_id_idx").on(table.conversationId),
  ]
);

