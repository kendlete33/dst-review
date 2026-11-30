-- Projects become one namespace shared by tasks and notes, with note_folders as the registry.
--
-- Only task projects the notes side can actually hold are copied in. A project that is over-long
-- or contains a slash (reachable via the @"client/acme" quoted form) is deliberately skipped:
-- registering one would create a directory the notes UI then refuses to save any note into.
--
-- Whitespace is collapsed to match normalizeProjectName in src/lib/project-registry.ts. Case is
-- NOT folded, so "Work" and "work" stay distinct, exactly as they are on the tasks side today.
INSERT INTO "note_folders" ("path")
SELECT DISTINCT btrim(regexp_replace("project", '\s+', ' ', 'g'))
FROM "tasks"
WHERE "project" IS NOT NULL
  AND btrim(regexp_replace("project", '\s+', ' ', 'g')) <> ''
  AND length(btrim(regexp_replace("project", '\s+', ' ', 'g'))) <= 80
  AND btrim(regexp_replace("project", '\s+', ' ', 'g')) NOT IN ('.', '..')
  AND btrim(regexp_replace("project", '\s+', ' ', 'g')) !~ '[\\/\x00-\x1f]'
ON CONFLICT ("path") DO NOTHING;
