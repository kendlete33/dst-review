# Dstask Web

SvelteKit app for the hosted workspace.

## Local development

Use Node.js 24 and the repository-pinned pnpm 9.15.9. Copy `web/.env.example` to `web/.env` and set credentials for an isolated development database and Google OAuth client. From the repository root:

```sh
pnpm install
pnpm --filter dstask-web dev
```

Or run `pnpm install` from `web/`, then `pnpm dev` there. The UI scaffold can run without Neon. Set `DATABASE_URL` in `web/.env` for server database access; supply it in the shell environment for CLI migrations. See [`src/lib/server/db/README.md`](src/lib/server/db/README.md).

## Deploy to Vercel

The app uses `@sveltejs/adapter-vercel`. In Vercel, import this repository and set the project **Root Directory** to `web`. Leave the framework preset and build command on automatic detection/defaults, use Node.js `24.x`, and keep the project on the Hobby plan. The pnpm workspace and lockfile live in the repository root, so run `corepack pnpm install` from the repository root and commit the updated `pnpm-lock.yaml` before the first deployment.

Add these Production environment variables in Vercel:

- `DATABASE_URL`: the pooled connection string from the existing Neon production branch.
- `BETTER_AUTH_URL`: `https://tasks.twodarklane.com`, the exact task app origin.
- `PUBLIC_WORKOUT_HOST`: `workouts.twodarklane.com`, only when the workout rollout is approved.
- `BLOB_READ_WRITE_TOKEN`: the token for the connected private image store, when uploads are enabled.
- `BETTER_AUTH_SECRET`: the existing random secret of at least 32 bytes; preserve it when adding the workout host.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
- `ALLOWED_EMAILS`: comma-separated Google account emails allowed to sign in. If it is empty, nobody can sign in with Google.
- `NOTES_API_TOKEN` and `TASKS_API_TOKEN` if you use the API; rotate these and update any callers. They can be omitted if unused.

Keep `https://tasks.twodarklane.com/api/auth/callback/google` in the Google OAuth client's authorized redirect URIs; add the workout callback during its approved rollout below. Keep the Railway callback while testing so rollback remains possible. Do not copy Preview environment variables from Production; previews should not receive production secrets or the production database URL.

Vercel does not run the Railway pre-deploy migration hook. The existing Neon database should already have the migrations applied by Railway; check the `drizzle.__drizzle_migrations` table before running anything. If a migration is actually pending, back up Neon first, then run `pnpm --filter dstask-web db:migrate` with `DATABASE_URL` set to that Neon branch. Never run pending migrations blindly: migration `0003` clears rows from `notes`.

After the first deployment, test Google sign-in, task and note reads/writes, and both API routes you use. Once Vercel is confirmed, rotate the Neon database password and update Vercel's `DATABASE_URL`, then redeploy and revoke the old password. Remove Railway's OAuth callback and old environment variables only after the cutover is verified.

## Interface and shared styles

For optional WhatsApp task capture through the Twilio sandbox, see [WhatsApp setup](docs/whatsapp.md).

The default task view is Today, followed by Upcoming, All tasks, Inbox and project views. Notes shares the same navigation shell. The task editor opens at the right on desktop and fills the screen on mobile.

For colour or shared component changes, start with [`src/lib/styles/README.md`](src/lib/styles/README.md). The palette and sizing tokens live in [`src/lib/styles/tokens.css`](src/lib/styles/tokens.css); reusable controls live in [`src/lib/styles/components.css`](src/lib/styles/components.css).

Run `pnpm --filter dstask-web test` for task-view/date tests and `pnpm --filter dstask-web check` for Svelte/TypeScript validation.

## Workout tracker setup

The tracker runs in this app and Vercel project, using the existing Neon database and a separate private Vercel Blob store. Workout records are private to the signed-in Better Auth account (`auth_user.id`); they do not use the task app's shared workspace. The tracker has its own shell and no link in task/notes navigation.

### Hostnames and sign-in

Production uses these exact settings after rollout approval:

```dotenv
BETTER_AUTH_URL=https://tasks.twodarklane.com
PUBLIC_WORKOUT_HOST=workouts.twodarklane.com
```

`BETTER_AUTH_URL` is an origin with no credentials, path or query. `PUBLIC_WORKOUT_HOST` is a bare hostname with no scheme, port, path or wildcard; the workout origin is always HTTPS. The server accepts only the configured task origin and exact workout origin, and returns HTTP 421 for other origins, including unconfigured Vercel aliases. Leave the workout value empty until its domain and callback are ready. Preview deployments need their own isolated credentials, database and exact host configuration.

On the workout host, `/` resolves to the internal `/workouts` route and `/exercises` to `/workouts/exercises`; the visible URL stays on the workout hostname. Tracker links use visible root paths such as `/templates`, `/history` and `/{workoutId}`. `/login`, `/api/*`, `/_app/*` and static assets retain their normal paths. The task host does not expose the internal `/workouts` pages.

The existing Google OAuth client needs both authorized redirect URIs:

```text
https://tasks.twodarklane.com/api/auth/callback/google
https://workouts.twodarklane.com/api/auth/callback/google
```

Keep the account allowlist in `src/lib/server/auth.ts`. Both origins use the same Better Auth secret and account database, with independent host-only session cookies. Sign in on each hostname; keep cross-subdomain cookies disabled. Do not trust forwarded host values or add wildcard/preview origins to the production allowlist.

### Local tracker development

The task app can use `BETTER_AUTH_URL=http://localhost:5173` with the workout hostname empty. The tracker requires an exact HTTPS hostname: `http://localhost:5173/workouts` is deliberately unavailable. To develop the tracker, configure a dedicated development HTTPS hostname/proxy or tunnel that forwards to the Vite server and preserves the external origin, set that bare hostname as `PUBLIC_WORKOUT_HOST`, and register its exact `/api/auth/callback/google` URI with a development Google OAuth client. Use a separate Neon development branch and a separate private Blob store. Keep production domains and credentials out of this configuration.

Vite loads `web/.env` for the app. Database CLI scripts require `DATABASE_URL` in the shell environment; they do not automatically load that file. Apply the existing migration history to the selected development database before using authenticated tracker screens; see the [database workflow](src/lib/server/db/README.md). An empty Blob token keeps external image URLs usable while private uploads are unavailable.

### Private exercise images

After approval, create a **Private** Vercel Blob store and connect it to this Vercel project, scoped to the intended environment. The connection supplies `BLOB_READ_WRITE_TOKEN`; keep it server-only in Vercel environment settings or `web/.env` for a separate development store. There is no public token or browser credential. A public Blob store is not suitable for this implementation. See [Vercel private storage](https://vercel.com/docs/vercel-blob/private-storage).

The server receives uploads at `POST /api/workouts/images`, checks the session, same origin and exercise owner, and validates bytes before calling Blob. JPEG, PNG and WebP files are limited to 3 MiB; decoded images are capped at 25 million pixels and normalized to WebP within 1600 × 1600 with metadata removed. Each exercise supports up to 20 images. `sharp` is a native dependency, so retain the platform packages selected by pnpm in the Vercel build. External HTTPS image links remain available with source, license and attribution fields.

Private reads go through the authenticated `/api/workouts/images/{id}` route and revalidate browser-private cache entries; Blob pathnames are not public image endpoints. Server-mediated uploads consume function CPU and incoming transfer, and private downloads also use function/transfer resources. Review current Vercel allowances during rollout. If Blob cleanup fails after a database/storage failure, reconcile orphan files and metadata using the owned exercise/image records; do not blindly delete paths that may still be referenced.

### Production handoff — requires approval

The code and migration are prepared locally. Tests, typechecking, builds, browser flows and database execution have not been run for this implementation; it is not a verified production deployment. Before rollout, arrange checks for existing task/notes behavior, both sign-in origins, owner isolation, image validation/private delivery, planned versus completed sets, template copying, autosave/resume, and phone layouts.

The following are explicit rollout actions for user approval:

1. Add `workouts.twodarklane.com` to the existing Vercel project, enter the DNS records Vercel supplies, and wait for TLS provisioning.
2. Add the workout callback URI to the existing Google OAuth client while retaining the task callback and account allowlist.
3. Create/connect the private Production Blob store and set the exact host and server-secret environment values. Keep Preview and Development isolated.
4. Inspect Neon migration history and a backup/recovery point. Confirm only `0009_workout_tracker` is pending, inspect its additive SQL, and apply it through the documented [migration workflow](src/lib/server/db/README.md). Stop if unrelated migrations are pending.
5. Deploy the reviewed code with the coordinated schema/environment settings, then check task/notes and tracker behavior on their respective hosts.

No DNS, OAuth, Blob resources, production secrets, production migrations or deployment settings are changed by local implementation.
