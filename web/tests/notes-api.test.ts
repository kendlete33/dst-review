import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_DOCUMENT, guardNotesApiRequest, hasValidNotesApiToken, parseCreateNote, parsePatchNote } from '../src/lib/server/notes-api.ts';

const token = 'test-token-notes-api-not-a-real-secret';

test('notes API accepts only the configured bearer token', () => {
 assert.equal(hasValidNotesApiToken(`Bearer ${token}`, token), true);
 assert.equal(hasValidNotesApiToken(`Bearer ${token}`, undefined), false);
 assert.equal(hasValidNotesApiToken(`Bearer ${token}`, 'too-short'), false);
 assert.equal(hasValidNotesApiToken('Bearer wrong', token), false);
 assert.equal(hasValidNotesApiToken(token, token), false);
 assert.equal(hasValidNotesApiToken(null, token), false);
});

test('notes API request guard rejects browser cookies and stays within its route', async () => {
 const cookieOnly = new Request('https://example.test/api/v1/notes', { headers: { Cookie: 'session=valid' } });
 const denied = guardNotesApiRequest(cookieOnly, '/api/v1/notes', token, true);
 assert.equal(denied?.status, 401);
 assert.equal(denied?.headers.get('www-authenticate'), 'Bearer realm="notes"');
 assert.equal(denied?.headers.get('cache-control'), 'no-store');
 assert.deepEqual(await denied?.json(), { error: 'Unauthorized.' });

 const authorized = new Request('https://example.test/api/v1/notes/123', { headers: { Authorization: `Bearer ${token}` } });
 assert.equal(guardNotesApiRequest(authorized, '/api/v1/notes/123', token, true), null);
 assert.equal(guardNotesApiRequest(cookieOnly, '/api/v1/notes-other', token, true), null);
 assert.equal(guardNotesApiRequest(cookieOnly, '/notes', token, true), null);
 assert.equal(guardNotesApiRequest(authorized, '/api/v1/notes/123', undefined, true)?.status, 503);
 assert.equal(guardNotesApiRequest(authorized, '/api/v1/notes/123', token, false)?.status, 503);
});

const agenda = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Agenda' }] }] };

test('create accepts a document body and an optional directory but rejects unknown fields', () => {
 const valid = parseCreateNote({ title: '  Meeting notes  ', body: agenda, folderPath: 'Work' });
 assert.equal(valid.success, true);
 if (valid.success) assert.deepEqual(valid.data, { title: 'Meeting notes', body: agenda, folderPath: 'Work' });
 assert.equal(parseCreateNote({ title: '', body: agenda }).success, false);
 assert.equal(parseCreateNote({ title: 'Note', body: agenda, userId: 'someone-else' }).success, false);
 // Bodies are ProseMirror documents now, not Markdown strings.
 assert.equal(parseCreateNote({ title: 'Note', body: '# Agenda' }).success, false);
 assert.equal(parseCreateNote({ title: 'Note', body: { type: 'paragraph' } }).success, false);
});

test('create defaults an omitted body to an empty document', () => {
 const valid = parseCreateNote({ title: 'Empty' });
 assert.equal(valid.success, true);
 if (valid.success) assert.deepEqual(valid.data.body, EMPTY_DOCUMENT);
});

test('patch changes only supplied fields and rejects empty updates', () => {
 const valid = parsePatchNote({ body: agenda });
 assert.equal(valid.success, true);
 if (valid.success) assert.deepEqual(valid.data, { body: agenda });
 assert.equal(parsePatchNote({}).success, false);
 assert.equal(parsePatchNote({ folderPath: null }).success, true);
 assert.equal(parsePatchNote({ body: 42 }).success, false);
 assert.equal(parsePatchNote({ body: 'Revised' }).success, false);
});
