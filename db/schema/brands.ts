import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { sessions, users } from "./auth";

export interface BrandColors {
  primary?: string;
  secondary?: string;
  accent?: string;
}

export const brands = pgTable(
  "brands",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUserId: uuid("owner_user_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    guestSessionId: uuid("guest_session_id").references(() => sessions.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    logoUrl: text("logo_url"),
    bio: text("bio"),
    industry: text("industry"),
    companySize: text("company_size"),
    websiteUrl: text("website_url"),
    businessEmail: text("business_email"),
    businessPhone: text("business_phone"),
    location: text("location"),
    targetAudience: text("target_audience"),
    primaryChannels: jsonb("primary_channels")
      .$type<string[]>()
      .default([])
      .notNull(),
    colors: jsonb("colors").$type<BrandColors>().default({}).notNull(),
    toneOfVoice: text("tone_of_voice"),
    automationPaused: boolean("automation_paused").default(false).notNull(),
    isGuestDemo: boolean("is_guest_demo").default(false).notNull(),
    onboardingCompletedAt: timestamp("onboarding_completed_at", {
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("brands_owner_user_id_idx").on(table.ownerUserId),
    index("brands_guest_session_id_idx").on(table.guestSessionId),
  ]
);

export const brandFacts = pgTable(
  "brand_facts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    key: text("key").notNull(),
    value: text("value").notNull(),
    sourceUrl: text("source_url"),
    version: integer("version").default(1).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("brand_facts_brand_cat_key_idx").on(
      table.brandId,
      table.category,
      table.key
    ),
  ]
);

export const oauthTokens = pgTable(
  "oauth_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    accountLabel: text("account_label").notNull(),
    encryptedAccessToken: text("encrypted_access_token"),
    encryptedRefreshToken: text("encrypted_refresh_token"),
    scopes: jsonb("scopes").$type<string[]>().default([]).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("oauth_tokens_brand_id_idx").on(table.brandId)]
);

