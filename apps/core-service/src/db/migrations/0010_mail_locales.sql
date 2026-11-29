CREATE TABLE "core"."mail_locales" (
	"email" text PRIMARY KEY NOT NULL,
	"language" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mail_locales_language_check" CHECK (language in ('en', 'uk'))
);
