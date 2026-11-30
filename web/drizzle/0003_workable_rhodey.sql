DELETE FROM "notes";
--> statement-breakpoint
ALTER TABLE "notes" ALTER COLUMN "body" DROP DEFAULT;
--> statement-breakpoint
ALTER TABLE "notes" ALTER COLUMN "body" SET DATA TYPE jsonb USING "body"::jsonb;
--> statement-breakpoint
ALTER TABLE "notes" ALTER COLUMN "body" SET DEFAULT '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb;
