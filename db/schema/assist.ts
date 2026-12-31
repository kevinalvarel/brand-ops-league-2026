import { index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { brands } from "./brands";
import { conversations, messages } from "./leads-inbox";

export const followUps = pgTable(
  "follow_ups",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    templateName: text("template_name"),
    sendAt: timestamp("send_at", { withTimezone: true }).notNull(),
    status: text("status", {
      enum: ["scheduled", "sending", "sent", "cancelled", "failed"],
    })
      .default("scheduled")
      .notNull(),
    note: text("note"),
    messageId: uuid("message_id").references(() => messages.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("follow_ups_brand_due_idx").on(table.brandId, table.status, table.sendAt)],
);

export const brandRules = pgTable(
  "brand_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    ruleText: text("rule_text").notNull(),
    evidence: jsonb("evidence").$type<string[]>().default([]).notNull(),
    status: text("status", { enum: ["proposed", "active", "dismissed"] })
      .default("proposed")
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (table) => [index("brand_rules_brand_status_idx").on(table.brandId, table.status)],
);
