# Database setup

The hosted app uses Neon Postgres. Set `DATABASE_URL` to the pooled connection string for the intended Neon branch. The web app reads `web/.env` locally; database CLI scripts read the shell environment and do not automatically load that file. Keep credentials server-only. Use separate Neon branches/databases for development, Preview and Production.

The task/notes workspace uses the existing tables. Workout tables use `auth_user.id` ownership for exercises, images, templates and sessions. Private image bytes are stored in Vercel Blob; their ordering, provenance and ownership metadata are in Postgres. Authentication and transactional workout writes use the existing `pg` dependency with this same `DATABASE_URL`.

## Schema changes and generated migrations

After changing `schema.ts` or `auth-schema.ts`, generate a migration from the repository root:

```sh
pnpm web:db:generate
```

Or use `pnpm --filter dstask-web db:generate --name <migration_name>` to name it. Inspect the generated SQL, snapshot and `drizzle/meta/_journal.json` together before committing. Generation does not apply SQL to Neon. Preserve the existing migration files and journal; do not rewrite applied history or use schema push as a shortcut.

The workout feature ships `drizzle/0009_workout_tracker.sql` and its generated `0009_snapshot.json`. The SQL creates eight workout tables and their indexes/constraints, with references to `auth_user`. It does not alter or delete existing task, note or auth data. Earlier committed snapshots stop at 0003 even though SQL/journal entries continue through 0008; the 0009 snapshot captures the full current schema. Do not regenerate 0009 during deployment, which could reintroduce already-applied changes from 0004–0008.

## Applying migrations

Vercel does not apply migrations automatically. The migration command applies **all pending migrations**, not a selected filename. Production migration execution is a separate rollout action that requires approval.

Before applying to any existing Neon branch:

1. Confirm the target branch/database and arrange its backup/recovery point.
2. Inspect its Drizzle history with the Neon SQL editor or an authorized SQL client:

   ```sql
   SELECT id, hash, created_at
   FROM drizzle.__drizzle_migrations
   ORDER BY created_at;
   ```

3. Compare the applied history with `drizzle/meta/_journal.json` and the committed SQL. For the workout rollout, confirm migrations 0000–0008 are already accounted for and `0009_workout_tracker` is the only pending entry. Review `0009_workout_tracker.sql` for additive workout-only statements. If the table is absent, history is unclear, or unrelated migrations are pending, stop and resolve that state before running the command. Do not insert history rows or mark migrations applied merely to bypass them.
4. With `DATABASE_URL` securely supplied in the shell for that exact branch, run from the repository root:

   ```sh
   pnpm --filter dstask-web db:migrate
   ```

5. Inspect migration history and the expected tables afterward, then check application behavior before proceeding with production deployment.

A new isolated development database needs the full existing migration history rather than only 0009. Use it without production data. Migration `0002` adds shared note directories and standalone notes. Migration `0003` replaces Markdown note bodies with ProseMirror JSONB and permanently clears all rows in `notes`; it preserves `note_folders`, tasks and other tables. Never run pending migrations blindly on an existing database.

No database migration was applied as part of the workout implementation. Runtime/database behavior remains unverified.

## Authentication and workout hosts

Better Auth stores Google-linked users, accounts, sessions and verification records in `auth_*`. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET` (a random secret of at least 32 bytes), and the task origin in `BETTER_AUTH_URL`.

Production host configuration after rollout approval is:

```dotenv
BETTER_AUTH_URL=https://tasks.twodarklane.com
PUBLIC_WORKOUT_HOST=workouts.twodarklane.com
```

The workout value is a bare exact hostname and always uses HTTPS. Both origins must be registered with the Google OAuth client:

```text
https://tasks.twodarklane.com/api/auth/callback/google
https://workouts.twodarklane.com/api/auth/callback/google
```

The email allowlist lives in `src/lib/server/auth.ts`; unauthorized Google accounts are rejected before user/session creation. The two hosts share the account database and Better Auth secret while keeping separate host-only session cookies. Keep cross-subdomain cookies disabled and do not copy production credentials into previews. See [`web/README.md`](../../../../README.md#workout-tracker-setup) for local HTTPS host setup, private Blob settings and the production handoff actions.
