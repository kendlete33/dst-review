-- A task can belong to a note: the meeting or mini-project it came out of. One note owns many
-- tasks; the reverse lookup off tasks_note_id_idx is what fills the note's task panel.
--
-- ON DELETE SET NULL is load-bearing. With CASCADE, deleting a meeting note would delete every
-- task that came out of it.
ALTER TABLE "tasks" ADD COLUMN "note_id" uuid;
--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_note_id_notes_id_fk"
  FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "tasks_note_id_idx" ON "tasks" USING btree ("note_id");
