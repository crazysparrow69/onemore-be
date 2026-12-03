CREATE TABLE "core"."admin_actions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"admin_id" text,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"target_label" text,
	"note" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_actions_action_check" CHECK (action in ('user_block', 'user_unblock', 'user_delete', 'role_change', 'post_hide', 'post_unhide', 'comment_hide', 'comment_unhide', 'report_dismiss', 'exercise_create', 'exercise_update', 'exercise_archive', 'exercise_restore')),
	CONSTRAINT "admin_actions_target_type_check" CHECK (target_type in ('user', 'post', 'comment', 'exercise', 'report'))
);
--> statement-breakpoint
ALTER TABLE "core"."exercises" ADD COLUMN "curated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "core"."reports" ADD COLUMN "resolution" text;--> statement-breakpoint
ALTER TABLE "core"."users" ADD COLUMN "blocked_at" timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "core"."users" ADD COLUMN "block_reason" text;--> statement-breakpoint
ALTER TABLE "core"."users" ADD COLUMN "blocked_by" text;--> statement-breakpoint
ALTER TABLE "core"."admin_actions" ADD CONSTRAINT "admin_actions_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "core"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_actions_created_idx" ON "core"."admin_actions" USING btree ("created_at" desc,"id" desc);--> statement-breakpoint
CREATE INDEX "admin_actions_target_idx" ON "core"."admin_actions" USING btree ("target_type","target_id");--> statement-breakpoint
ALTER TABLE "core"."users" ADD CONSTRAINT "users_blocked_by_users_id_fk" FOREIGN KEY ("blocked_by") REFERENCES "core"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reports_target_idx" ON "core"."reports" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "users_blocked_idx" ON "core"."users" USING btree ("blocked_at") WHERE "core"."users"."blocked_at" is not null;--> statement-breakpoint
CREATE INDEX "users_email_search_idx" ON "core"."users" USING btree (lower("email") text_pattern_ops);--> statement-breakpoint
ALTER TABLE "core"."reports" ADD CONSTRAINT "reports_resolution_check" CHECK (resolution in ('dismissed', 'content_hidden', 'user_blocked', 'user_deleted'));
--> statement-breakpoint
UPDATE "core"."reports" SET "resolution" = 'dismissed' WHERE "resolved_at" IS NOT NULL;
