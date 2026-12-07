ALTER TABLE "users" ADD COLUMN "signup_source" varchar(32);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "signup_source_detail" varchar(120);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "signup_utm" jsonb;