import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isEmailAllowed, normalizeEmail, parseAllowedEmails } from '../src/lib/server/allowed-emails.ts';

test('an unset or empty allowlist allows nobody', () => {
	for (const raw of [undefined, null, '', '   ', ',,,']) {
		const allowed = parseAllowedEmails(raw);
		assert.equal(allowed.size, 0);
		assert.equal(isEmailAllowed('someone@example.com', allowed), false);
	}
});

test('entries are trimmed, lower-cased and de-duplicated', () => {
	const allowed = parseAllowedEmails(' Alice@Example.com,bob@example.com , alice@example.com ');
	assert.deepEqual([...allowed].sort(), ['alice@example.com', 'bob@example.com']);
});

test('malformed entries are ignored rather than widening access', () => {
	const allowed = parseAllowedEmails('alice@example.com, not-an-email, @example.com, bob@, carol @example.com');
	assert.deepEqual([...allowed], ['alice@example.com']);
});

test('matching is case and whitespace insensitive', () => {
	const allowed = parseAllowedEmails('alice@example.com');
	assert.equal(isEmailAllowed('  ALICE@example.COM ', allowed), true);
	assert.equal(isEmailAllowed('alice@example.org', allowed), false);
});

test('missing emails are never allowed', () => {
	const allowed = parseAllowedEmails('alice@example.com');
	assert.equal(isEmailAllowed(undefined, allowed), false);
	assert.equal(isEmailAllowed(null, allowed), false);
	assert.equal(isEmailAllowed('', allowed), false);
});

test('normalizeEmail trims and lower-cases', () => {
	assert.equal(normalizeEmail('  Bob@Example.COM\n'), 'bob@example.com');
});
