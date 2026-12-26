import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth";
import { brands } from "./brands";
import { approvalStatusEnum } from "./enums";

export const approvalRequests = pgTable(
  "approval_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    actionType: text("action_type").notNull(),
    payloadJson: jsonb("payload_json")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    status: approvalStatusEnum("status").default("pending").notNull(),
    reviewedBy: uuid("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("approval_requests_brand_status_created_idx").on(
      table.brandId,
      table.status,
      table.createdAt
    ),
  ]
);

export const executionTraces = pgTable(
  "execution_traces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    runId: text("run_id").notNull(),
    toolName: text("tool_name").notNull(),
    inputJson: jsonb("input_json")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    outputJson: jsonb("output_json")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    approvalId: uuid("approval_id").references(() => approvalRequests.id, {
      onDelete: "set null",
    }),
    latencyMs: integer("latency_ms").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("execution_traces_brand_run_created_idx").on(
      table.brandId,
      table.runId,
      table.createdAt
    ),
  ]
);

