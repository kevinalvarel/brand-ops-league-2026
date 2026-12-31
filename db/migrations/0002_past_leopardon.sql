CREATE TYPE "public"."delivery_status" AS ENUM('pending', 'sent', 'simulated', 'failed');--> statement-breakpoint
ALTER TABLE "draft_fact_links" DROP CONSTRAINT "draft_fact_links_fact_id_brand_facts_id_fk";
--> statement-breakpoint
ALTER TABLE "draft_fact_links" ALTER COLUMN "fact_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "brands" ADD COLUMN "channel_profiles" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "brands" ADD COLUMN "auto_reply_approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "oauth_tokens" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "subject" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "template_name" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "delivery_status" "delivery_status";--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "delivery_error" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "draft_fact_links" ADD CONSTRAINT "draft_fact_links_fact_id_brand_facts_id_fk" FOREIGN KEY ("fact_id") REFERENCES "public"."brand_facts"("id") ON DELETE set null ON UPDATE no action;