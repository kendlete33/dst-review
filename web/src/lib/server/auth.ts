import type { Auth } from 'better-auth';
import type { Pool as PgPool } from 'pg';
import { env } from '$env/dynamic/private';
import { getWorkoutOrigin } from '$lib/host-routing';

const authInstances = new Map<string, Promise<Auth<any>>>();
let pool: PgPool | undefined;

// Comma-separated Google account emails allowed to sign in, e.g. ALLOWED_EMAILS=you@example.com,partner@example.com
function getAllowedEmails(): Set<string> {
	return new Set(
		(env.ALLOWED_EMAILS ?? '')
			.split(',')
			.map((email) => email.trim().toLowerCase())
			.filter(Boolean)
	);
}

export function getAllowedAppOrigins(): string[] {
	const configured = new URL(env.BETTER_AUTH_URL || 'http://localhost:5173');
	if (configured.username || configured.password || configured.pathname !== '/' || configured.search || configured.hash) {
		throw new Error('BETTER_AUTH_URL must be an origin without credentials, a path or a query.');
	}
	const workoutOrigin = getWorkoutOrigin();
	return [...new Set([configured.origin, ...(workoutOrigin ? [workoutOrigin] : [])])];
}

export function isAllowedAppOrigin(url: URL): boolean {
	return getAllowedAppOrigins().includes(url.origin);
}

export function getAuth(url: URL) {
	if (!isAllowedAppOrigin(url)) throw new Error('Untrusted authentication origin.');
	const baseURL = url.origin;
	let auth = authInstances.get(baseURL);
	if (!auth) {
		auth = createAuth(baseURL).catch((error) => {
			authInstances.delete(baseURL);
			throw error;
		});
		authInstances.set(baseURL, auth);
	}
	return auth;
}

async function createAuth(baseURL: string): Promise<Auth<any>> {
	const { betterAuth } = await import('better-auth');
	const { drizzleAdapter } = await import('better-auth/adapters/drizzle');
	const { Pool } = await import('pg');
	const { drizzle } = await import('drizzle-orm/node-postgres');
	const authSchema = await import('./auth-schema');

	if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required for authentication.');
	if (!env.BETTER_AUTH_SECRET) throw new Error('BETTER_AUTH_SECRET is required for authentication.');
	if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
		throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are required for authentication.');
	}

	pool ??= new Pool({ connectionString: env.DATABASE_URL });
	const authDb = drizzle(pool, { schema: authSchema });
	const created = betterAuth({
		appName: 'Dstask',
		baseURL,
		secret: env.BETTER_AUTH_SECRET,
		trustedOrigins: getAllowedAppOrigins(),
		// Keep sessions host-only; do not share cookies across the two subdomains.
		advanced: { crossSubDomainCookies: { enabled: false } },
		database: drizzleAdapter(authDb, { provider: 'pg', schema: authSchema }),
		user: {
			validateUserInfo: ({ user, source }) => {
				if (source.oauth?.providerId !== 'google') return;
				if (!user.email || !getAllowedEmails().has(user.email.trim().toLowerCase())) {
					return {
						error: 'email_not_allowed',
						errorDescription: 'This Google account is not allowed to access Dstask.'
					};
				}
			}
		},
		socialProviders: {
			google: {
				clientId: env.GOOGLE_CLIENT_ID,
				clientSecret: env.GOOGLE_CLIENT_SECRET,
				requireEmailVerification: true,
				prompt: 'select_account'
			}
		},
		emailAndPassword: { enabled: false },
		account: { accountLinking: { enabled: false } }
	});
	return created;
}

export async function closeAuthPool() {
	await pool?.end();
	pool = undefined;
	authInstances.clear();
}
