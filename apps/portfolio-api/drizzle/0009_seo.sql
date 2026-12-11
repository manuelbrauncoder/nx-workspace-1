CREATE TABLE "seo" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"title" jsonb NOT NULL,
	"description" jsonb NOT NULL,
	"og_image" jsonb,
	"away_title" jsonb,
	"away_title_delay_seconds" integer DEFAULT 3 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seo_single_row" CHECK ("seo"."id" = 1)
);
