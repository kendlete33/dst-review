import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTaskGroups, inContext, localDate, addDays, parseTaskContext, urgencyDisplay, urgencyScore, type ViewTask } from '../src/lib/task-views.ts';

test('a context hides only the other context, so untagged tasks stay visible', () => {
 assert.equal(inContext({ tags: [] }, 'work'), true);
 assert.equal(inContext({ tags: ['errand'] }, 'work'), true);
 assert.equal(inContext({ tags: ['work'] }, 'work'), true);
 assert.equal(inContext({ tags: ['home'] }, 'work'), false);
 assert.equal(inContext({ tags: ['work'] }, 'home'), false);
 assert.equal(inContext({ tags: ['home', 'work'] }, 'work'), true);
 assert.equal(inContext({ tags: ['home'] }, 'all'), true);
});

test('an unknown context cookie falls back to all', () => {
 assert.equal(parseTaskContext('work'), 'work');
 assert.equal(parseTaskContext('office'), 'all');
 assert.equal(parseTaskContext(undefined), 'all');
});

const task = (id: string, dueAt: string | null, project: string | null = 'Work', priority = 'P2'): ViewTask => ({ id, summary: id, dueAt, project, priority, tags: [], description: null, completed: false });
const today = '2026-10-15';
const tasks = [task('old', '2026-10-14'), task('now', today), task('tomorrow', '2026-10-16'), task('seventh', '2026-10-22'), task('later', '2026-10-23'), task('undated', null), task('inbox', null, null)];
const groups = (view: string, options = {}) => buildTaskGroups(tasks, { view, today, ...options });

test('Today shows overdue, today and the next seven days without losing undated tasks from All', () => {
 assert.deepEqual(groups('today').map(g => [g.label, g.tasks.map(t => t.id)]), [['Overdue', ['old']], ['Today', ['now']], ['Next 7 days', ['tomorrow', 'seventh']]]);
 assert.equal(groups('all').flatMap(g => g.tasks).length, 7);
});
test('Inbox means no project, including tasks with dates', () => {
 assert.deepEqual(groups('inbox').flatMap(g => g.tasks).map(t => t.id), ['inbox']);
});
test('Upcoming keeps all dated tasks and separates distant weeks', () => {
 const result = groups('upcoming');
 assert.equal(result.flatMap(g => g.tasks).length, 5);
 assert.ok(result.some(g => g.label.startsWith('Week of')));
});
test('Project, search and priority filters compose', () => {
 const result = groups('project', { project: 'Work', search: 'NOW', priority: 'P2' });
 assert.deepEqual(result.flatMap(g => g.tasks).map(t => t.id), ['now']);
 assert.equal(groups('all', { priority: 'P0' }).length, 0);
});
test('Sorting puts undated tasks last and respects priority', () => {
 const rows = [task('low', null, 'Work', 'P3'), task('high', null, 'Work', 'P1'), task('dated', today)];
 assert.deepEqual(buildTaskGroups(rows, {view:'all', today, sort:'due'}).flatMap(g => g.tasks).map(t=>t.id), ['dated','high','low']);
 assert.deepEqual(buildTaskGroups(rows, {view:'all', today, sort:'priority'}).flatMap(g => g.tasks).map(t=>t.id), ['high','dated','low']);
});
test('in-progress tasks stay at the top in urgency order for every sort, across groups', () => {
 const activeSoon = { ...task('active-soon', '2026-10-16', 'Work', 'P2'), startedAt: '2026-10-15T10:00:00Z' };
 const activeLater = { ...task('active-later', '2026-10-23', 'Other', 'P0'), startedAt: '2026-10-15T11:00:00Z' };
 const ordinary = task('ordinary', '2026-10-15', 'Work', 'P0');
 const items = [ordinary, activeSoon, activeLater];
 for (const sort of ['urgency', 'due', 'priority', 'title'] as const) {
  const result = buildTaskGroups(items, { view: 'all', today, sort });
  assert.deepEqual(result.flatMap(group => group.tasks).map(item => item.id), ['active-later', 'active-soon', 'ordinary']);
 }
});
test('Date arithmetic crosses month, year and daylight-saving boundaries', () => {
 assert.equal(addDays('2026-12-31', 1), '2027-01-01');
 assert.equal(addDays('2026-10-24', 2), '2026-10-26');
 assert.equal(localDate(new Date(2026, 9, 15, 0, 15)), today);
});

test('urgency uses the desktop weights for fields available on web', async () => {
 const { urgencyScore } = await import('../src/lib/task-views.ts');
 const now = new Date('2026-10-15T12:00:00Z');
 const webTask = { ...task('dependent', '2026-10-16', 'Work', 'P1'), createdAt: '2026-10-01T12:00:00Z', description: 'Plan', tags: ['one', 'two'], unblocksCount: 2 };
 // P1 20 + due within one day 22 + age 2 + description 3 + two tags 2.7 + project 2 + two unblocked tasks 10.
 assert.equal(urgencyScore(webTask, now), 61.7);
 assert.equal(urgencyScore({...webTask, description:'  '}, now), urgencyScore(webTask, now) - 3);
});

test('urgency is the default order within each group while date remains selectable', () => {
 const urgent = { ...task('urgent', '2026-10-20', 'Work', 'P0'), createdAt: '2026-10-01T12:00:00Z' };
 const near = { ...task('near', '2026-10-16', 'Work', 'P2'), createdAt: '2026-10-01T12:00:00Z' };
 assert.deepEqual(buildTaskGroups([near, urgent], {view:'all', today, now:new Date('2026-10-15T12:00:00Z')}).flatMap(g=>g.tasks).map(t=>t.id), ['urgent','near']);
 assert.deepEqual(buildTaskGroups([urgent, near], {view:'all', today, sort:'due'}).flatMap(g=>g.tasks).map(t=>t.id), ['near','urgent']);
});

test('tasks that unblock other open tasks rise in urgency', async () => {
 const { urgencyScore } = await import('../src/lib/task-views.ts');
 const base = { ...task('base', null), createdAt: '2026-10-15T12:00:00Z' };
 const now = new Date('2026-10-15T12:00:00Z');
 assert.equal(urgencyScore({...base, unblocksCount: 4}, now) - urgencyScore(base, now), 15);
});

test('urgency order ignores differences too small to show, so an optimistic row does not jump', () => {
 const now = new Date('2026-10-15T12:00:00Z');
 const base = { project: 'Work', priority: 'P2' as const, dueAt: null, tags: [], description: null, completed: false };
 // Same task twice: a local placeholder created now, and the server's copy created a moment later.
 const placeholder = { ...base, id: 'optimistic-1', summary: 'Write the report', createdAt: new Date('2026-10-15T11:59:58Z') };
 const saved = { ...base, id: 'a0000000-0000-4000-8000-000000000000', summary: 'Write the report', createdAt: new Date('2026-10-15T11:59:59Z') };
 const neighbour = { ...base, id: 'b0000000-0000-4000-8000-000000000000', summary: 'Answer the email', createdAt: new Date('2026-10-15T11:59:58Z') };
 const order = (task: typeof saved) => buildTaskGroups([neighbour, task], { view: 'all', today: '2026-10-15', now }).flatMap(group => group.tasks).map(item => item.summary);
 assert.deepEqual(order(placeholder), order(saved));
 assert.deepEqual(order(saved), ['Answer the email', 'Write the report']);
});

test('urgencyDisplay matches the score the row prints', () => {
 const now = new Date('2026-10-15T12:00:00Z');
 const task = { id: 'a', summary: 'a', project: 'Work', priority: 'P1' as const, dueAt: '2026-10-15', tags: ['x'], description: null, completed: false, createdAt: new Date('2026-10-01T12:00:00Z') };
 assert.equal(urgencyDisplay(task, now).toFixed(1), urgencyScore(task, now).toFixed(1));
});
