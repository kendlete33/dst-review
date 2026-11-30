CREATE TABLE "note_folders" (
	"path" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"folder_path" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_folder_path_note_folders_path_fk" FOREIGN KEY ("folder_path") REFERENCES "public"."note_folders"("path") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notes_folder_path_idx" ON "notes" USING btree ("folder_path");