/** Calendar dates stay YYYY-MM-DD throughout the UI; due dates are date-only, not instants. */
export interface ViewTask {
 id: string;
 summary: string;
 project: string | null;
 priority: string;
 dueAt: Date | string | null;
 tags: string[];
 description: string | null;
 /** The note this task came out of, and that note's title resolved for display and search. */
 noteId?: string | null;
 noteTitle?: string | null;
 completed: boolean;
 startedAt?: Date | string | null;
 createdAt?: Date | string;
 unblocksCount?: number;
}
export type TaskView = 'today' | 'upcoming' | 'all' | 'inbox' | 'project' | 'completed';
export const taskContexts = ['all', 'work', 'home'] as const;
export type TaskContext = typeof taskContexts[number];
export const contextTags = ['work', 'home'] as const;
export const contextCookie = 'dstask-context';
export function parseTaskContext(value: unknown): TaskContext {
 return taskContexts.includes(value as TaskContext) ? value as TaskContext : 'all';
}
/**
 * A context hides tasks that belong to the other context rather than demanding its own tag, so an
 * untagged task never silently disappears. A task tagged with both stays visible in both.
 */
export function inContext(task: Pick<ViewTask, 'tags'>, context: TaskContext): boolean {
 if (context === 'all' || task.tags.includes(context)) return true;
 return !contextTags.some(tag => tag !== context && task.tags.includes(tag));
}
export type TaskSort = 'urgency' | 'due' | 'priority' | 'title';
export interface TaskGroup<T> { key: string; label: string; tasks: T[] }
export const projectPalette = ['#2757A5', '#AD3934', '#E5BF35', '#755191', '#567A4C', '#3C7F91', '#D37B4D', '#8C658D', '#D45D4C', '#397C8A', '#7461A8', '#A96D25', '#4E815E', '#B14F78', '#5672B5', '#7A7836'] as const;
export function projectAccent(name: string | null, colors: Record<string, string> = {}): string | null {
 if (!name) return null;
 if (colors[name]) return colors[name];
 let hash = 0;
 for (const character of name.toLocaleLowerCase()) hash = (hash * 31 + character.charCodeAt(0)) | 0;
 return projectPalette[(hash >>> 0) % projectPalette.length];
}
export function localDate(date = new Date()): string {
 return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function dueDate(value: Date | string): string {
 return typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}
export function addDays(date: string, days: number): string {
 const value = new Date(`${date}T12:00:00Z`);
 value.setUTCDate(value.getUTCDate() + days);
 return value.toISOString().slice(0, 10);
}
export function dateLabel(date: string, options: Intl.DateTimeFormatOptions = {}): string {
 return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', ...options, timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
}
/** Matches the desktop urgency weights for fields supported by the web task model. */
export function urgencyScore(task: ViewTask, now: Date): number {
 const priority = ({ P0: 30, P1: 20, P2: 10, P3: 0 } as Record<string, number>)[task.priority] ?? 10;
 const dueValue = task.dueAt ? Date.parse(`${dueDate(task.dueAt)}T00:00:00.000Z`) : NaN;
 const daysUntilDue = Number.isFinite(dueValue) ? (dueValue - now.getTime()) / 86_400_000 : Infinity;
 const due = daysUntilDue <= 0 ? 25 : daysUntilDue <= 1 ? 22 : daysUntilDue <= 3 ? 18 : daysUntilDue <= 7 ? 12 : daysUntilDue <= 14 ? 6 : daysUntilDue <= 30 ? 2 : 0;
 const created = task.createdAt instanceof Date ? task.createdAt.getTime() : task.createdAt ? Date.parse(task.createdAt) : NaN;
 const ageDays = Number.isFinite(created) ? Math.max(0, (now.getTime() - created) / 86_400_000) : 0;
 const age = Math.min(10, ageDays / 7);
 const tags = task.tags.length ? (task.tags.length === 1 ? 0.8 : task.tags.length === 2 ? 0.9 : 1) * 3 : 0;
 const dependencyBoost = Math.min(15, (task.unblocksCount ?? 0) * 5);
 return priority + due + age + (task.description?.trim() ? 3 : 0) + tags + (task.project ? 2 : 0) + dependencyBoost;
}

/**
 * The score as the row actually displays it. Sorting on the raw value orders tasks by differences
 * far below one decimal place - mostly age measured in milliseconds - so two rows showing the same
 * number would swap places for no visible reason, and an optimistic task would jump when the
 * server's copy replaced it.
 */
export function urgencyDisplay(task: ViewTask, now: Date): number {
 return Math.round(urgencyScore(task, now) * 10) / 10;
}

export function buildTaskGroups<T extends ViewTask>(tasks: T[], options: {
 view: string; today: string; project?: string; search?: string; priority?: string; sort?: TaskSort; now?: Date;
}): TaskGroup<T>[] {
 const { view, today, project, search = '', priority = '', sort = 'urgency', now = new Date(`${today}T12:00:00.000Z`) } = options;
 const weekEnd = addDays(today, 7);
 const query = search.trim().toLocaleLowerCase();
 const filtered = tasks.filter(task => {
  const date = task.dueAt ? dueDate(task.dueAt) : '';
  if (view === 'today' && (!date || date > weekEnd)) return false;
  if (view === 'upcoming' && !date) return false;
  if (view === 'inbox' && task.project) return false;
  if (view === 'project' && task.project !== project) return false;
  if (priority && task.priority !== priority) return false;
  return !query || [task.summary, task.project, task.description, task.noteTitle, ...task.tags].some(value => value?.toLocaleLowerCase().includes(query));
 });
 const byDate = (a: T, b: T) => (a.dueAt ? dueDate(a.dueAt) : '9999').localeCompare(b.dueAt ? dueDate(b.dueAt) : '9999');
 const compare = (a: T, b: T) => {
  if (sort === 'title') return a.summary.localeCompare(b.summary);
  if (sort === 'urgency') {
   return urgencyDisplay(b, now) - urgencyDisplay(a, now) || a.priority.localeCompare(b.priority) || byDate(a, b) || a.summary.localeCompare(b.summary) || a.id.localeCompare(b.id);
  }
  if (sort === 'priority') return a.priority.localeCompare(b.priority) || byDate(a, b) || a.summary.localeCompare(b.summary);
  return byDate(a, b) || a.priority.localeCompare(b.priority) || a.summary.localeCompare(b.summary);
 };
 filtered.sort((a, b) => view !== 'completed' && !!a.startedAt !== !!b.startedAt
  ? (a.startedAt ? -1 : 1)
  : view !== 'completed' && a.startedAt && b.startedAt
   ? urgencyDisplay(b, now) - urgencyDisplay(a, now) || a.priority.localeCompare(b.priority) || byDate(a, b) || a.summary.localeCompare(b.summary) || a.id.localeCompare(b.id)
   : compare(a, b));
 const groups = new Map<string, TaskGroup<T>>();
 for (const task of filtered) {
  const date = task.dueAt ? dueDate(task.dueAt) : '';
  let key = task.project || ''; let label = task.project || 'Inbox';
  if (view === 'today' || view === 'upcoming') {
   if (date < today) { key = '0'; label = 'Overdue'; }
   else if (date === today) { key = '1'; label = 'Today'; }
   else if (view === 'today') { key = '2'; label = 'Next 7 days'; }
   else if (date <= weekEnd) { key = date; label = date === addDays(today, 1) ? 'Tomorrow' : dateLabel(date, { weekday: 'long' }); }
   else {
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const monday = addDays(date, -((weekday + 6) % 7));
    key = `week-${monday}`; label = `Week of ${dateLabel(monday, { year: 'numeric' })}`;
   }
  }
  const group = groups.get(key) ?? { key, label, tasks: [] };
  group.tasks.push(task); groups.set(key, group);
 }
 return [...groups.values()].sort((a, b) => a.key.localeCompare(b.key));
}
