-- The SEO settings leave the portfolio content for the table "seo". The stored section moves over
-- with its title, description and preview image; the away title stays empty until an admin sets
-- one. A row that is already in "seo" wins, so the migration can run again without changes.
INSERT INTO "seo" ("id", "title", "description", "og_image", "updated_at")
SELECT 1, "content" -> 'title', "content" -> 'description', "content" -> 'ogImage', "updated_at"
FROM "portfolio_sections"
WHERE "key" = 'seo' AND "content" ? 'title' AND "content" ? 'description'
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
DELETE FROM "portfolio_sections" WHERE "key" = 'seo';
