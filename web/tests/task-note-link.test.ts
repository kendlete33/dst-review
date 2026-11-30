import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linkedTasksForNote, noteSummaryFor, noteTaskCounts } from '../src/lib/task-note-link.ts';
import type { ViewTask } from '../src/lib/task-views.ts';

type LinkedTask = ViewTask & { noteId?: string | null };

const task = (id: string, noteId: string | null, overrides: Partial<LinkedTask> = {}): LinkedTask => ({
	id,
	summary: id,
	project: 'Work',
	priority: 'P2',
	dueAt: null,
	tags: [],
	description: null,
	completed: false,
	noteId,
	...overrides
});

const today = '2026-10-21';

test('a note collects only its own tasks, split by completion', () => {
	const tasks = [
		task('standup-a', 'note-1'),
		task('standup-b', 'note-1', { completed: true }),
		task('elsewhere', 'note-2'),
		task('unlinked', null)
	];
	const linked = linkedTasksForNote(tasks, 'note-1', { today });
	assert.deepEqual(linked.open.map((t) => t.id), ['standup-a']);
	assert.deepEqual(linked.completed.map((t) => t.id), ['standup-b']);
});

test('a note with no tasks, and no note at all, both come back empty', () => {
	assert.deepEqual(linkedTasksForNote([task('a', 'note-1')], 'note-2', { today }), { open: [], completed: [] });
	assert.deepEqual(linkedTasksForNote([task('a', 'note-1')], null, { today }), { open: [], completed: [] });
});

test('linked tasks come back in the same urgency order the tasks page uses', () => {
	const now = new Date('2026-10-21T12:00:00Z');
	const tasks = [
		task('low', 'note-1', { priority: 'P3' }),
		task('urgent', 'note-1', { priority: 'P0' }),
		task('normal', 'note-1')
	];
	const linked = linkedTasksForNote(tasks, 'note-1', { today, now });
	assert.deepEqual(linked.open.map((t) => t.id), ['urgent', 'normal', 'low']);
});

test('noteSummaryFor returns null for an unlinked task and for a note already deleted', () => {
	const notes = [{ id: 'note-1', title: 'Sprint planning' }];
	assert.deepEqual(noteSummaryFor(task('a', 'note-1'), notes), { id: 'note-1', title: 'Sprint planning' });
	assert.equal(noteSummaryFor(task('b', null), notes), null);
	// The note is gone but this client has not reloaded; it must not throw.
	assert.equal(noteSummaryFor(task('c', 'note-gone'), notes), null);
});

test('noteTaskCounts tallies open and completed per note, ignoring unlinked tasks', () => {
	const counts = noteTaskCounts([
		task('a', 'note-1'),
		task('b', 'note-1', { completed: true }),
		task('c', 'note-1'),
		task('d', 'note-2'),
		task('e', null)
	]);
	assert.deepEqual(counts, { 'note-1': { open: 2, completed: 1 }, 'note-2': { open: 1, completed: 0 } });
	assert.deepEqual(noteTaskCounts([]), {});
});
