/**
 * Sign-in allowlist helpers.
 *
 * ALLOWED_EMAILS is a comma-separated list of Google account emails, for example
 * `you@example.com, partner@example.com`. Entries are trimmed and lower-cased,
 * duplicates collapse, and anything that does not look like an email is ignored
 * so a stray comma or typo cannot accidentally widen access.
 */

const EMAIL_SHAPE = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

export function normalizeEmail(email: string): string {
	return email.trim().toLowerCase();
}

export function parseAllowedEmails(raw: string | undefined | null): ReadonlySet<string> {
	const allowed = new Set<string>();
	for (const entry of (raw ?? '').split(',')) {
		const email = normalizeEmail(entry);
		if (EMAIL_SHAPE.test(email)) allowed.add(email);
	}
	return allowed;
}

export function isEmailAllowed(email: string | undefined | null, allowed: ReadonlySet<string>): boolean {
	if (!email) return false;
	return allowed.has(normalizeEmail(email));
}
