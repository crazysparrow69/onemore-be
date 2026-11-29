ALTER TABLE "core"."users" ADD COLUMN "onboarded_at" timestamp with time zone;--> statement-breakpoint
UPDATE "core"."users" SET "onboarded_at" = "created_at";
