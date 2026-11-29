CREATE TABLE "core"."account_deletion_codes" (
	"user_id" text PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "account_deletion_codes_attempts_check" CHECK ("core"."account_deletion_codes"."attempts" >= 0),
	CONSTRAINT "account_deletion_codes_expiry_check" CHECK ("core"."account_deletion_codes"."expires_at" > "core"."account_deletion_codes"."sent_at")
);
