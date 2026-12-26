ALTER TABLE "brands" ADD COLUMN "industry" text;--> statement-breakpoint
ALTER TABLE "brands" ADD COLUMN "company_size" text;--> statement-breakpoint
ALTER TABLE "brands" ADD COLUMN "website_url" text;--> statement-breakpoint
ALTER TABLE "brands" ADD COLUMN "business_email" text;--> statement-breakpoint
ALTER TABLE "brands" ADD COLUMN "business_phone" text;--> statement-breakpoint
ALTER TABLE "brands" ADD COLUMN "location" text;--> statement-breakpoint
ALTER TABLE "brands" ADD COLUMN "target_audience" text;--> statement-breakpoint
ALTER TABLE "brands" ADD COLUMN "primary_channels" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "brands" ADD COLUMN "onboarding_completed_at" timestamp with time zone;