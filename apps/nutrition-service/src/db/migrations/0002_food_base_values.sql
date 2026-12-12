ALTER TABLE "nutrition"."food_entries" DROP CONSTRAINT "food_entries_source_check";--> statement-breakpoint
ALTER TABLE "nutrition"."food_entries" DROP CONSTRAINT "food_entries_unit_check";--> statement-breakpoint
ALTER TABLE "nutrition"."food_entries" DROP CONSTRAINT "food_entries_amount_check";--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" DROP CONSTRAINT "user_foods_meal_check";--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" DROP CONSTRAINT "user_foods_amount_check";--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" DROP CONSTRAINT "user_foods_unit_check";--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" DROP CONSTRAINT "user_foods_values_check";--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" DROP CONSTRAINT "user_foods_use_count_check";--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD COLUMN "base_calories_kcal" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD COLUMN "base_protein_g" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD COLUMN "base_fat_g" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD COLUMN "base_carbs_g" numeric(8, 2);--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD COLUMN "recent_amounts" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD COLUMN "usual_amount" numeric(7, 1);--> statement-breakpoint
UPDATE "nutrition"."user_foods" SET
  "unit" = coalesce("unit", 'serving'),
  "base_calories_kcal" = least(round("calories_kcal" * "factor"."value", 2), 10000),
  "base_protein_g" = CASE WHEN "protein_g" IS NULL THEN NULL ELSE least(round("protein_g" * "factor"."value", 2), 1000) END,
  "base_fat_g" = CASE WHEN "fat_g" IS NULL THEN NULL ELSE least(round("fat_g" * "factor"."value", 2), 1000) END,
  "base_carbs_g" = CASE WHEN "carbs_g" IS NULL THEN NULL ELSE least(round("carbs_g" * "factor"."value", 2), 1000) END
FROM (
  SELECT "id",
    CASE
      WHEN "amount" IS NULL THEN 1
      WHEN "unit" IN ('g', 'ml') THEN 100 / "amount"
      ELSE 1 / "amount"
    END AS "value"
  FROM "nutrition"."user_foods"
) AS "factor"
WHERE "user_foods"."id" = "factor"."id";--> statement-breakpoint
UPDATE "nutrition"."food_entries" SET "amount" = 1, "unit" = 'serving' WHERE "amount" IS NULL;--> statement-breakpoint
WITH "recent" AS (
  SELECT "e"."user_food_id" AS "food_id", "e"."amount",
    row_number() OVER (PARTITION BY "e"."user_food_id" ORDER BY "e"."created_at" DESC, "e"."id" DESC) AS "age"
  FROM "nutrition"."food_entries" "e"
  JOIN "nutrition"."user_foods" "f" ON "f"."id" = "e"."user_food_id" AND "f"."unit" = "e"."unit"
), "top" AS (
  SELECT "food_id", "amount", "age",
    count(*) OVER (PARTITION BY "food_id") AS "n",
    row_number() OVER (PARTITION BY "food_id" ORDER BY "amount", "age") AS "pos"
  FROM "recent" WHERE "age" <= 5
), "usual" AS (
  SELECT "food_id",
    jsonb_agg("amount" ORDER BY "age") AS "amounts",
    CASE
      WHEN "n" < 3 THEN (array_agg("amount" ORDER BY "age"))[1]
      WHEN "n" % 2 = 1 THEN (array_agg("amount") FILTER (WHERE "pos" = ("n" + 1) / 2))[1]
      ELSE (array_agg("amount" ORDER BY "age") FILTER (WHERE "pos" IN ("n" / 2, "n" / 2 + 1)))[1]
    END AS "value"
  FROM "top" GROUP BY "food_id", "n"
)
UPDATE "nutrition"."user_foods" SET
  "recent_amounts" = "usual"."amounts",
  "usual_amount" = "usual"."value"
FROM "usual" WHERE "user_foods"."id" = "usual"."food_id";--> statement-breakpoint
ALTER TABLE "nutrition"."food_entries" ALTER COLUMN "amount" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "nutrition"."food_entries" ALTER COLUMN "unit" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ALTER COLUMN "unit" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ALTER COLUMN "base_calories_kcal" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ALTER COLUMN "use_count" SET DEFAULT 0;--> statement-breakpoint
CREATE INDEX "food_entries_food_created_idx" ON "nutrition"."food_entries" USING btree ("user_food_id","created_at" desc);--> statement-breakpoint
ALTER TABLE "nutrition"."food_entries" DROP COLUMN "source";--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" DROP COLUMN "amount";--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" DROP COLUMN "meal";--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" DROP COLUMN "calories_kcal";--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" DROP COLUMN "protein_g";--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" DROP COLUMN "fat_g";--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" DROP COLUMN "carbs_g";--> statement-breakpoint
ALTER TABLE "nutrition"."food_entries" ADD CONSTRAINT "food_entries_unit_check" CHECK (unit in ('g', 'ml', 'pcs', 'serving'));--> statement-breakpoint
ALTER TABLE "nutrition"."food_entries" ADD CONSTRAINT "food_entries_amount_check" CHECK ("nutrition"."food_entries"."amount" > 0);--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD CONSTRAINT "user_foods_note_check" CHECK ("nutrition"."user_foods"."note" is null or char_length("nutrition"."user_foods"."note") between 1 and 2000);--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD CONSTRAINT "user_foods_usual_amount_check" CHECK ("nutrition"."user_foods"."usual_amount" is null or "nutrition"."user_foods"."usual_amount" > 0);--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD CONSTRAINT "user_foods_unit_check" CHECK (unit in ('g', 'ml', 'pcs', 'serving'));--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD CONSTRAINT "user_foods_values_check" CHECK ("nutrition"."user_foods"."base_calories_kcal" between 0 and 10000 and ("nutrition"."user_foods"."base_protein_g" is null or "nutrition"."user_foods"."base_protein_g" between 0 and 1000) and ("nutrition"."user_foods"."base_fat_g" is null or "nutrition"."user_foods"."base_fat_g" between 0 and 1000) and ("nutrition"."user_foods"."base_carbs_g" is null or "nutrition"."user_foods"."base_carbs_g" between 0 and 1000));--> statement-breakpoint
ALTER TABLE "nutrition"."user_foods" ADD CONSTRAINT "user_foods_use_count_check" CHECK ("nutrition"."user_foods"."use_count" >= 0);
