CREATE TABLE "page_view_counts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"day" date NOT NULL,
	"path" text NOT NULL,
	"entry" boolean NOT NULL,
	"referrer_host" text,
	"ref" text,
	"country" text,
	"device" text NOT NULL,
	"lang" text NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "page_view_counts_combination_key" UNIQUE NULLS NOT DISTINCT("day","path","entry","referrer_host","ref","country","device","lang")
);
--> statement-breakpoint
CREATE INDEX "page_view_counts_day_idx" ON "page_view_counts" USING btree ("day");