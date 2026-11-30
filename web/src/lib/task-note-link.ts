import { buildTaskGroups, type ViewTask } from './task-views.ts';

/**
 * The task side of a note. A task's `noteId` records where it came from - the meeting, the
 * mini-project - not where its documentation lives; that is a `[[wikilink]]` in its description.
 */
export interface NoteSummaryRef {
	id: string;
	title: string;
}

export interface NoteTaskCounts {
	open: number;
	completed: number;
}

/** Open tasks first, each group ordered exactly as the tasks page orders them. */
export function linkedTasksForNote<T extends ViewTask & { noteId?: string | null }>(
	tasks: T[],
	noteId: string | null,
	options: { today: string; now?: Date } = { today: '' }
): { open: T[]; completed: T[] } {
	if (!noteId) return { open: [], completed: [] };
	const mine = tasks.filter((task) => task.noteId === noteId);
	const order = (subset: T[]) =>
		buildTaskGroups(subset, { view: 'all', today: options.today, now: options.now }).flatMap((group) => group.tasks);
	return { open: order(mine.filter((task) => !task.completed)), completed: order(mine.filter((task) => task.completed)) };
}

/**
 * The note a task belongs to, or null when it belongs to none - or when the note has been deleted
 * and this client has not reloaded yet, which the database models as the id simply going null.
 */
export function noteSummaryFor(
	task: { noteId?: string | null },
	notes: NoteSummaryRef[]
): NoteSummaryRef | null {
	if (!task.noteId) return null;
	return notes.find((note) => note.id === task.noteId) ?? null;
}

/** Per-note tallies for the notebook sidebar, keyed by note id. */
export function noteTaskCounts(tasks: { noteId?: string | null; completed: boolean }[]): Record<string, NoteTaskCounts> {
	const counts: Record<string, NoteTaskCounts> = {};
	for (const task of tasks) {
		if (!task.noteId) continue;
		const entry = counts[task.noteId] ?? { open: 0, completed: 0 };
		if (task.completed) entry.completed += 1;
		else entry.open += 1;
		counts[task.noteId] = entry;
	}
	return counts;
}
