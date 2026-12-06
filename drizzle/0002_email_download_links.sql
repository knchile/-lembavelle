ALTER TABLE "reader_libraries" ADD COLUMN "link_download_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "reader_libraries" ADD COLUMN "link_sent_at" timestamp with time zone;