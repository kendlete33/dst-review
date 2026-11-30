import { and, asc, count, eq, isNull } from 'drizzle-orm';
import { isWorkoutHost } from '$lib/host-routing';
import type { LayoutServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import { noteFolders, notes, preferences, tasks } from '$lib/server/db/schema';
import { mergeProjectEntries, normalizeProjectName } from '$lib/project-registry';

/**
 * Projects and their colours are shared by the tasks and notes pages, so both are loaded here
 * rather than in either route. Before this existed the colour preference was read only by the
 * tasks page, which is why notes had no project colours.
 */
export const load: LayoutServerLoad = async ({ locals, url }) => {
	// /login is resolved rather than redirected (see hooks.server.ts), so this load runs there too.
	// Querying would make an unauthenticated page depend on the database for nothing.
	if (isWorkoutHost(url) || !locals.user) return { projectColors: {}, projectEntries: [] };

	const db = getDb();
	const [colorPreference, registry, taskProjects, noteProjects] = await Promise.all([
		db.select({ value: preferences.value }).from(preferences)
			.where(and(isNull(preferences.userId), eq(preferences.key, 'project-colors'))).limit(1),
		db.select({ path: noteFolders.path }).from(noteFolders).orderBy(asc(noteFolders.path)),
		db.select({ name: tasks.project, total: count() }).from(tasks)
			.where(and(isNull(tasks.userId), eq(tasks.completed, false))).groupBy(tasks.project),
		db.select({ name: notes.folderPath, total: count() }).from(notes).groupBy(notes.folderPath)
	]);

	const value = colorPreference[0]?.value;
	const projectColors = value && typeof value === 'object' && !Array.isArray(value)
		? value as Record<string, string>
		: {};

	/** Folds already-grouped rows by normalised name, so " Work" and "Work " land in one bucket. */
	const tally = (rows: { name: string | null; total: number }[]) => {
		const counts: Record<string, number> = {};
		for (const { name, total } of rows) {
			const project = normalizeProjectName(name);
			if (project) counts[project] = (counts[project] ?? 0) + total;
		}
		return counts;
	};

	return {
		projectColors,
		// Named `projectEntries`, not `projects`: the tasks page already returns `projects` as its
		// grouped task payload, and page data silently shadows layout data on a key collision.
		projectEntries: mergeProjectEntries(registry.map((row) => row.path), tally(taskProjects), tally(noteProjects))
	};
};
