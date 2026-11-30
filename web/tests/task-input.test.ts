import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuickTask } from '../src/lib/task-input.ts';

test('the open view fills in a project or due date the input leaves out', () => {
 const today = '2026-10-15';
 assert.equal(parseQuickTask('Call the plumber', today, { dueDate: today }).dueDate, today);
 assert.equal(parseQuickTask('Call the plumber', today, { project: 'House' }).project, 'House');
 // Anything typed wins over the view.
 assert.equal(parseQuickTask('Call the plumber due:tomorrow', today, { dueDate: today }).dueDate, '2026-10-16');
 assert.equal(parseQuickTask('Call the plumber @Garden', today, { project: 'House' }).project, 'Garden');
});

test('due:none and @inbox opt out of the view default', () => {
 const today = '2026-10-15';
 const undated = parseQuickTask('Someday idea due:none', today, { dueDate: today });
 assert.equal(undated.dueDate, '');
 assert.equal(undated.summary, 'Someday idea');
 assert.equal(undated.error, undefined);
 const unfiled = parseQuickTask('Stray thought @inbox', today, { project: 'House' });
 assert.equal(unfiled.project, '');
 assert.equal(unfiled.summary, 'Stray thought');
});

test('the context tags a new task unless another context tag is typed', () => {
 const defaults = { tag: 'work', tagChoices: ['work', 'home'] };
 assert.deepEqual(parseQuickTask('Email Sam #urgent', '2026-10-15', defaults).tags, ['urgent', 'work']);
 assert.deepEqual(parseQuickTask('Fix the tap #home', '2026-10-15', defaults).tags, ['home']);
 assert.deepEqual(parseQuickTask('Email Sam #work', '2026-10-15', defaults).tags, ['work']);
});

test('an unparseable due date still reports an error rather than taking the view default', () => {
 const parsed = parseQuickTask('Task due:nope', '2026-10-15', { dueDate: '2026-10-15' });
 assert.match(parsed.error ?? '', /due:none/);
 assert.equal(parsed.dueDate, '2026-10-15');
});
