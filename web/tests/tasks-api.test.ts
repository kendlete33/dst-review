import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guardTasksApiRequest, parseCreateTask, parsePatchTask } from '../src/lib/server/tasks-api.ts';

const token = 'test-token-tasks-api-not-a-real-secret';

test('task API requires its bearer token, not a browser cookie or notes token', () => {
 const cookieOnly = new Request('https://example.test/api/v1/tasks', { headers: { Cookie: 'session=valid' } });
 assert.equal(guardTasksApiRequest(cookieOnly, '/api/v1/tasks', token, true)?.status, 401);
 const authorized = new Request('https://example.test/api/v1/tasks/123', { headers: { Authorization: `Bearer ${token}` } });
 assert.equal(guardTasksApiRequest(authorized, '/api/v1/tasks/123', token, true), null);
 assert.equal(guardTasksApiRequest(authorized, '/api/v1/tasks/123', undefined, true)?.status, 503);
 assert.equal(guardTasksApiRequest(authorized, '/api/v1/tasks/123', token, false)?.status, 503);
 assert.equal(guardTasksApiRequest(cookieOnly, '/api/v1/tasks-other', token, true), null);
});

test('task creation defaults optional fields and validates app limits', () => {
 const result = parseCreateTask({ summary: '  Write API docs  ' });
 assert.equal(result.success, true);
 if (result.success) assert.deepEqual(result.data, {
  summary: 'Write API docs', project: null, priority: 'P2', dueAt: null,
  description: null, noteId: null, tags: [], completed: false
 });
 assert.equal(parseCreateTask({ summary: '' }).success, false);
 assert.equal(parseCreateTask({ summary: 'A', dueDate: '2026-02-30' }).success, false);
 assert.equal(parseCreateTask({ summary: 'A', userId: 'another-user' }).success, false);
});

test('task patch updates only supplied fields and normalizes tags and completion', () => {
 const result = parsePatchTask({ dueDate: '2026-10-17', project: '', tags: ['Work', 'work'], completed: true });
 assert.equal(result.success, true);
 if (result.success) {
  assert.deepEqual(result.data, {
   dueAt: new Date('2026-10-17T00:00:00.000Z'), project: null, tags: ['work'], completed: true
  });
 }
 assert.equal(parsePatchTask({}).success, false);
 assert.equal(parsePatchTask({ priority: 'P9' }).success, false);
 assert.equal(parsePatchTask({ completedAt: '2026-10-17' }).success, false);
});

test('the task scratch field is `description`; the old `note` key is refused outright', () => {
 const created = parseCreateTask({ summary: 'Rotate the certs', description: 'Runbook is in [[Cert rotation]].' });
 assert.equal(created.success, true);
 if (created.success) assert.equal(created.data.description, 'Runbook is in [[Cert rotation]].');
 assert.equal(parsePatchTask({ description: 'Updated' }).success, true);
 assert.equal(parsePatchTask({ description: null }).success, true);
 // strictObject means an agent still sending `note` gets a hard rejection rather than silence.
 assert.equal(parseCreateTask({ summary: 'Rotate the certs', note: 'Old field' }).success, false);
 assert.equal(parsePatchTask({ note: 'Old field' }).success, false);
 assert.equal(parseCreateTask({ summary: 'Too long', description: 'x'.repeat(50_001) }).success, false);
});
