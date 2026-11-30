import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyOptimisticTasks, makeOptimisticTask } from '../src/lib/optimistic-tasks.ts';
import type { ViewTask } from '../src/lib/task-views.ts';

const task = (id: string): ViewTask => ({ id, summary: id, project: 'Work', priority: 'P2', dueAt: null, tags: [], description: null, completed: false });

test('a newly submitted task appears before the server refresh, then reconciles without duplication', () => {
 const created = makeOptimisticTask('optimistic-1', 'Write notes @Work #docs due:today P1', '2026-10-15');
 assert.ok(created);
 const before = applyOptimisticTasks([], [], [created], []);
 assert.deepEqual(before.open.map(item => item.summary), ['Write notes']);
 assert.deepEqual({ ...before.open[0], createdAt: undefined }, { id:'optimistic-1', summary:'Write notes', project:'Work', priority:'P1', dueAt:'2026-10-15', tags:['docs'], description:null, completed:false, createdAt: undefined, unblocksCount: 0 });
 assert.ok(before.open[0].createdAt instanceof Date);
 const after = applyOptimisticTasks([task('saved-1')], [], [], []);
 assert.deepEqual(after.open.map(item => item.id), ['saved-1']);
});

test('invalid quick input is not shown as a task and rollback restores server state', () => {
 assert.equal(makeOptimisticTask('optimistic-2', '@Work', '2026-10-15'), null);
 assert.equal(makeOptimisticTask('optimistic-3', 'Task due:nope', '2026-10-15'), null);
 const base = [task('existing')];
 assert.deepEqual(applyOptimisticTasks(base, [], [], []).open.map(item => item.id), ['existing']);
});

test('completing a task immediately moves it to recent completions; failure rolls it back', () => {
 const base = [task('a'), task('b')];
 const pending = applyOptimisticTasks(base, [], [], ['a']);
 assert.deepEqual(pending.open.map(item => item.id), ['b']);
 assert.deepEqual(pending.completed.map(item => [item.id, item.completed]), [['a', true]]);
 const rollback = applyOptimisticTasks(base, [], [], []);
 assert.deepEqual(rollback.open.map(item => item.id), ['a', 'b']);
 assert.deepEqual(rollback.completed, []);
});

test('multiple pending creates and completions remain independent', () => {
 const result = applyOptimisticTasks([task('a'), task('b')], [], [task('optimistic-1'), task('optimistic-2')], ['a']);
 assert.deepEqual(result.open.map(item => item.id), ['optimistic-1', 'optimistic-2', 'b']);
 assert.deepEqual(result.completed.map(item => item.id), ['a']);
});

test('a task created and then completed in the same session does not come back', () => {
 const created = makeOptimisticTask('optimistic-1', 'Ship the thing', '2026-10-15');
 assert.ok(created);
 // While saving, the placeholder carries the list on its own.
 assert.deepEqual(applyOptimisticTasks([], [], [created], []).open.map(item => item.summary), ['Ship the thing']);
 // The server answers and the placeholder is dropped.
 const saved = { ...task('saved-1'), summary: 'Ship the thing' };
 assert.deepEqual(applyOptimisticTasks([saved], [], [], []).open.map(item => item.id), ['saved-1']);
 // Completing it takes it out of the open list, and the refreshed payload keeps it out.
 assert.deepEqual(applyOptimisticTasks([saved], [], [], ['saved-1']).open, []);
 const afterRefresh = applyOptimisticTasks([], [{ ...saved, completed: true }], [], []);
 assert.deepEqual(afterRefresh.open, []);
 assert.deepEqual(afterRefresh.completed.map(item => item.id), ['saved-1']);
});
