CREATE TABLE "core"."follows" (
	"follower_id" text NOT NULL,
	"followee_id" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp (3) with time zone,
	CONSTRAINT "follows_follower_id_followee_id_pk" PRIMARY KEY("follower_id","followee_id"),
	CONSTRAINT "follows_not_self_check" CHECK (follower_id <> followee_id),
	CONSTRAINT "follows_status_check" CHECK (status in ('accepted', 'pending'))
);
--> statement-breakpoint
CREATE TABLE "core"."post_comments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"post_id" uuid NOT NULL,
	"author_id" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"hidden_at" timestamp (3) with time zone
);
--> statement-breakpoint
CREATE TABLE "core"."post_likes" (
	"post_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "post_likes_post_id_user_id_pk" PRIMARY KEY("post_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "core"."post_media" (
	"post_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	CONSTRAINT "post_media_post_id_media_id_pk" PRIMARY KEY("post_id","media_id"),
	CONSTRAINT "post_media_position_unique" UNIQUE("post_id","position")
);
--> statement-breakpoint
CREATE TABLE "core"."posts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"author_id" text NOT NULL,
	"workout_id" uuid,
	"text" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp (3) with time zone,
	"hidden_at" timestamp (3) with time zone
);
--> statement-breakpoint
CREATE TABLE "core"."reports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"reporter_id" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp (3) with time zone,
	"resolved_by" text,
	CONSTRAINT "reports_reporter_target_unique" UNIQUE("reporter_id","target_type","target_id"),
	CONSTRAINT "reports_target_type_check" CHECK (target_type in ('post', 'comment', 'user')),
	CONSTRAINT "reports_reason_check" CHECK (reason in ('spam', 'abuse', 'inappropriate', 'other'))
);
--> statement-breakpoint
CREATE TABLE "core"."user_blocks" (
	"blocker_id" text NOT NULL,
	"blocked_id" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_blocks_blocker_id_blocked_id_pk" PRIMARY KEY("blocker_id","blocked_id"),
	CONSTRAINT "user_blocks_not_self_check" CHECK (blocker_id <> blocked_id)
);
--> statement-breakpoint
CREATE TABLE "core"."workout_media" (
	"workout_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	CONSTRAINT "workout_media_workout_id_media_id_pk" PRIMARY KEY("workout_id","media_id"),
	CONSTRAINT "workout_media_position_unique" UNIQUE("workout_id","position")
);
--> statement-breakpoint
ALTER TABLE "core"."media_assets" DROP CONSTRAINT "media_assets_purpose_check";--> statement-breakpoint
ALTER TABLE "core"."media_assets" ADD COLUMN "width" integer;--> statement-breakpoint
ALTER TABLE "core"."media_assets" ADD COLUMN "height" integer;--> statement-breakpoint
ALTER TABLE "core"."users" ADD COLUMN "bio" text;--> statement-breakpoint
ALTER TABLE "core"."users" ADD COLUMN "profile_visibility" text DEFAULT 'public' NOT NULL;--> statement-breakpoint
ALTER TABLE "core"."users" ADD COLUMN "workouts_visibility" text DEFAULT 'followers' NOT NULL;--> statement-breakpoint
ALTER TABLE "core"."follows" ADD CONSTRAINT "follows_follower_id_users_id_fk" FOREIGN KEY ("follower_id") REFERENCES "core"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."follows" ADD CONSTRAINT "follows_followee_id_users_id_fk" FOREIGN KEY ("followee_id") REFERENCES "core"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."post_comments" ADD CONSTRAINT "post_comments_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "core"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."post_comments" ADD CONSTRAINT "post_comments_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "core"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."post_likes" ADD CONSTRAINT "post_likes_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "core"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."post_likes" ADD CONSTRAINT "post_likes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "core"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."post_media" ADD CONSTRAINT "post_media_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "core"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."post_media" ADD CONSTRAINT "post_media_media_id_media_assets_id_fk" FOREIGN KEY ("media_id") REFERENCES "core"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."posts" ADD CONSTRAINT "posts_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "core"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."posts" ADD CONSTRAINT "posts_workout_id_workout_sessions_id_fk" FOREIGN KEY ("workout_id") REFERENCES "core"."workout_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."reports" ADD CONSTRAINT "reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "core"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."reports" ADD CONSTRAINT "reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "core"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."user_blocks" ADD CONSTRAINT "user_blocks_blocker_id_users_id_fk" FOREIGN KEY ("blocker_id") REFERENCES "core"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."user_blocks" ADD CONSTRAINT "user_blocks_blocked_id_users_id_fk" FOREIGN KEY ("blocked_id") REFERENCES "core"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."workout_media" ADD CONSTRAINT "workout_media_workout_id_workout_sessions_id_fk" FOREIGN KEY ("workout_id") REFERENCES "core"."workout_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "core"."workout_media" ADD CONSTRAINT "workout_media_media_id_media_assets_id_fk" FOREIGN KEY ("media_id") REFERENCES "core"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "follows_followee_idx" ON "core"."follows" USING btree ("followee_id","status","created_at" desc);--> statement-breakpoint
CREATE INDEX "follows_follower_idx" ON "core"."follows" USING btree ("follower_id","status","created_at" desc);--> statement-breakpoint
CREATE INDEX "post_comments_post_created_idx" ON "core"."post_comments" USING btree ("post_id","created_at","id");--> statement-breakpoint
CREATE INDEX "post_comments_author_idx" ON "core"."post_comments" USING btree ("author_id");--> statement-breakpoint
CREATE INDEX "post_likes_user_idx" ON "core"."post_likes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "post_media_media_idx" ON "core"."post_media" USING btree ("media_id");--> statement-breakpoint
CREATE INDEX "posts_author_created_idx" ON "core"."posts" USING btree ("author_id","created_at" desc,"id" desc);--> statement-breakpoint
CREATE INDEX "posts_workout_idx" ON "core"."posts" USING btree ("workout_id");--> statement-breakpoint
CREATE INDEX "reports_open_idx" ON "core"."reports" USING btree ("created_at","id") WHERE "core"."reports"."resolved_at" is null;--> statement-breakpoint
CREATE INDEX "user_blocks_blocked_idx" ON "core"."user_blocks" USING btree ("blocked_id");--> statement-breakpoint
CREATE INDEX "workout_media_media_idx" ON "core"."workout_media" USING btree ("media_id");--> statement-breakpoint
CREATE INDEX "users_nickname_search_idx" ON "core"."users" USING btree ("nickname" text_pattern_ops);--> statement-breakpoint
CREATE INDEX "users_name_search_idx" ON "core"."users" USING btree (lower("name") text_pattern_ops);--> statement-breakpoint
ALTER TABLE "core"."media_assets" ADD CONSTRAINT "media_assets_purpose_check" CHECK ("core"."media_assets"."purpose" in ('avatar', 'exercise_photo', 'post_photo'));--> statement-breakpoint
ALTER TABLE "core"."users" ADD CONSTRAINT "users_profile_visibility_check" CHECK (profile_visibility in ('public', 'private'));--> statement-breakpoint
ALTER TABLE "core"."users" ADD CONSTRAINT "users_workouts_visibility_check" CHECK (workouts_visibility in ('everyone', 'followers', 'nobody'));