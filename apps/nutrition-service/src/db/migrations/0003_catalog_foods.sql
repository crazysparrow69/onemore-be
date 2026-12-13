CREATE TABLE "nutrition"."catalog_food_translations" (
	"catalog_food_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"name" text NOT NULL,
	"name_key" text NOT NULL,
	"search_key" text NOT NULL,
	CONSTRAINT "catalog_food_translations_pk" PRIMARY KEY("catalog_food_id","locale"),
	CONSTRAINT "catalog_food_translations_locale_check" CHECK (locale in ('uk', 'en')),
	CONSTRAINT "catalog_food_translations_name_check" CHECK (char_length("nutrition"."catalog_food_translations"."name") between 1 and 200)
);
--> statement-breakpoint
CREATE TABLE "nutrition"."catalog_foods" (
	"id" uuid PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"source_id" text NOT NULL,
	"category" text NOT NULL,
	"unit" text NOT NULL,
	"base_calories_kcal" numeric(8, 2) NOT NULL,
	"base_protein_g" numeric(8, 2) NOT NULL,
	"base_fat_g" numeric(8, 2) NOT NULL,
	"base_carbs_g" numeric(8, 2) NOT NULL,
	"default_amount" numeric(7, 1) NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_foods_source_unique" UNIQUE("source","source_id"),
	CONSTRAINT "catalog_foods_source_check" CHECK (source in ('usda_sr', 'usda_foundation', 'usda_fndds', 'ciqual')),
	CONSTRAINT "catalog_foods_category_check" CHECK (category in ('fruit', 'veg', 'grain', 'bread', 'dairy', 'egg', 'meat', 'fish', 'legume', 'nut', 'fat', 'sweet', 'drink', 'dish')),
	CONSTRAINT "catalog_foods_unit_check" CHECK (unit in ('g', 'ml', 'pcs', 'serving')),
	CONSTRAINT "catalog_foods_values_check" CHECK ("nutrition"."catalog_foods"."base_calories_kcal" between 0 and 10000 and "nutrition"."catalog_foods"."base_protein_g" between 0 and 1000 and "nutrition"."catalog_foods"."base_fat_g" between 0 and 1000 and "nutrition"."catalog_foods"."base_carbs_g" between 0 and 1000),
	CONSTRAINT "catalog_foods_default_amount_check" CHECK ("nutrition"."catalog_foods"."default_amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "nutrition"."user_catalog_food_usage" (
	"user_id" text NOT NULL,
	"catalog_food_id" uuid NOT NULL,
	"recent_amounts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"usual_amount" numeric(7, 1),
	"use_count" integer DEFAULT 0 NOT NULL,
	"last_used_at" timestamp with time zone NOT NULL,
	CONSTRAINT "user_catalog_food_usage_pk" PRIMARY KEY("user_id","catalog_food_id"),
	CONSTRAINT "user_catalog_food_usage_usual_amount_check" CHECK ("nutrition"."user_catalog_food_usage"."usual_amount" is null or "nutrition"."user_catalog_food_usage"."usual_amount" > 0),
	CONSTRAINT "user_catalog_food_usage_use_count_check" CHECK ("nutrition"."user_catalog_food_usage"."use_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "nutrition"."food_entries" ADD COLUMN "catalog_food_id" uuid;--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD COLUMN "catalog_food_id" uuid;--> statement-breakpoint
ALTER TABLE "nutrition"."catalog_food_translations" ADD CONSTRAINT "catalog_food_translations_catalog_food_id_catalog_foods_id_fk" FOREIGN KEY ("catalog_food_id") REFERENCES "nutrition"."catalog_foods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nutrition"."user_catalog_food_usage" ADD CONSTRAINT "user_catalog_food_usage_catalog_food_id_catalog_foods_id_fk" FOREIGN KEY ("catalog_food_id") REFERENCES "nutrition"."catalog_foods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_catalog_food_usage_user_last_used_idx" ON "nutrition"."user_catalog_food_usage" USING btree ("user_id","last_used_at" desc);--> statement-breakpoint
ALTER TABLE "nutrition"."food_entries" ADD CONSTRAINT "food_entries_catalog_food_id_catalog_foods_id_fk" FOREIGN KEY ("catalog_food_id") REFERENCES "nutrition"."catalog_foods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD CONSTRAINT "user_foods_catalog_food_id_catalog_foods_id_fk" FOREIGN KEY ("catalog_food_id") REFERENCES "nutrition"."catalog_foods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "food_entries_user_catalog_created_idx" ON "nutrition"."food_entries" USING btree ("user_id","catalog_food_id","created_at" desc) WHERE "nutrition"."food_entries"."catalog_food_id" is not null;--> statement-breakpoint
ALTER TABLE "nutrition"."food_entries" ADD CONSTRAINT "food_entries_one_food_check" CHECK (num_nonnulls("nutrition"."food_entries"."user_food_id", "nutrition"."food_entries"."catalog_food_id") <= 1);