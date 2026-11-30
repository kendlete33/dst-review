-- `note` on a task invited the expectation that it belonged in the notes list; it never did and
-- never will. Renaming it to `description` makes it an honest scratch field and leaves the word
-- "note" to mean a real notebook entry.
--
-- Hand-written rather than generated: drizzle-kit's rename detection emits DROP + ADD when it
-- guesses wrong, which would silently discard every existing task description.
ALTER TABLE "tasks" RENAME COLUMN "note" TO "description";
