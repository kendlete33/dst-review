import { fail } from '@sveltejs/kit';
import { randomUUID } from 'node:crypto';
import { and, asc, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import { noteFolders, notes, preferences, taskDependencies, taskTags, tasks } from '$lib/server/db/schema';
import { parseQuickTask, parseTags, validDate } from '$lib/task-input';
import { contextCookie, contextTags, parseTaskContext, projectPalette } from '$lib/task-views';
import { canRegisterProject, normalizeProjectName } from '$lib/project-registry';

const priorities = ['P0', 'P1', 'P2', 'P3'] as const;
const taskInput = z.object({
	summary: z.string().trim().min(1, 'Add a task summary.').max(500, 'Keep the summary under 500 characters.'),
	project: z.string().trim().max(100, 'Keep the project name under 100 characters.').transform((value) => value || null),
	priority: z.enum(priorities),
	dueDate: z.string().refine((value) => !value || validDate(value), 'Choose a valid due date.')
		.transform((value) => value ? new Date(`${value}T00:00:00.000Z`) : null),
	description: z.string().max(50_000, 'Keep task descriptions under 50,000 characters.'),
	noteId: z.union([z.string().uuid(), z.literal('')]).transform((value) => value || null),
	tags: z.array(z.string().regex(/^[\w-]{1,40}$/, 'Tags can use letters, numbers, _ and - (up to 40 characters).')).max(20, 'Use up to 20 tags.')
});

function readTaskInput(formData: FormData) {
	const quick = formData.get('quick');
	if (typeof quick === 'string') {
		const todayInput = formData.get('today');
		const today = typeof todayInput === 'string' && validDate(todayInput) ? todayInput : new Date().toISOString().slice(0, 10);
		// The capture box inherits the open view's project and due date; `@inbox` and `due:none` opt out.
		const defaultProject = String(formData.get('defaultProject') ?? '').trim();
		const context = parseTaskContext(formData.get('defaultContext'));
		const defaults = {
			project: defaultProject,
			dueDate: formData.get('defaultDue') === 'today' ? today : '',
			tag: context === 'all' ? undefined : context,
			tagChoices: contextTags
		};
		const task = parseQuickTask(quick, today, defaults);
		if (task.error) return { success: false as const, error: { issues: [{ message: task.error }] } };
		return taskInput.safeParse({ ...task, description: '', noteId: '' });
	}
	return taskInput.safeParse({
		summary: formData.get('summary') ?? '',
		project: formData.get('project') ?? '',
		priority: formData.get('priority') ?? 'P2',
		dueDate: formData.get('dueDate') ?? '',
		description: formData.get('description') ?? '',
		noteId: formData.get('noteId') ?? '',
		tags: parseTags(String(formData.get('tags') ?? ''))
	});
}

function projectName(value: string | null) {
	return value?.trim() || 'Inbox';
}

/**
 * Adds a task's project to the shared registry so it shows up in the notebook too.
 *
 * Projects the notes side could never hold - over-long, or containing a slash from `@"client/acme"`
 * - are skipped rather than inserted. Registering one would create a directory the notes UI then
 * refuses to save any note into.
 */
async function registerProject(db: ReturnType<typeof getDb>, project: string | null) {
	const name = normalizeProjectName(project);
	if (!canRegisterProject(name)) return;
	await db.insert(noteFolders).values({ path: name }).onConflictDoNothing();
}

export const load: PageServerLoad = async ({ locals, cookies }) => {
	const db = getDb();
	const [projectColorsPreference] = await db.select({ value: preferences.value }).from(preferences)
		.where(and(isNull(preferences.userId), eq(preferences.key, 'project-colors'))).limit(1);
	const projectColors = projectColorsPreference?.value && typeof projectColorsPreference.value === 'object' && !Array.isArray(projectColorsPreference.value)
		? projectColorsPreference.value as Record<string, string>
		: {};
	const openTasks = await db.select().from(tasks)
		.where(and(isNull(tasks.userId), eq(tasks.completed, false)))
		.orderBy(asc(tasks.project), asc(tasks.priority), asc(tasks.dueAt), desc(tasks.createdAt));
	const completedTasks = await db.select().from(tasks)
		.where(and(isNull(tasks.userId), eq(tasks.completed, true)))
		.orderBy(desc(tasks.completedAt), desc(tasks.updatedAt))
		.limit(25);
	const projectTaskCounts = await db.select({ project: tasks.project, completed: tasks.completed, count: count() })
		.from(tasks).where(isNull(tasks.userId)).groupBy(tasks.project, tasks.completed);
	const projectTaskStats: Record<string, { total: number; completed: number }> = {};
	for (const row of projectTaskCounts) {
		const name = projectName(row.project);
		const stats = projectTaskStats[name] ?? { total: 0, completed: 0 };
		stats.total += row.count;
		if (row.completed) stats.completed += row.count;
		projectTaskStats[name] = stats;
	}
	const ids = [...openTasks, ...completedTasks].map((task) => task.id);
	const openIds = new Set(openTasks.map((task) => task.id));
	const [tags, dependencyEdges] = await Promise.all([
		ids.length ? db.select().from(taskTags).where(inArray(taskTags.taskId, ids)) : Promise.resolve([]),
		openIds.size ? db.select({ taskId: taskDependencies.taskId, dependsOnTaskId: taskDependencies.dependsOnTaskId }).from(taskDependencies).where(inArray(taskDependencies.dependsOnTaskId, [...openIds])) : Promise.resolve([])
	]);
	const unblocksByTask = new Map<string, number>();
	for (const edge of dependencyEdges) {
		if (openIds.has(edge.taskId)) unblocksByTask.set(edge.dependsOnTaskId, (unblocksByTask.get(edge.dependsOnTaskId) ?? 0) + 1);
	}
	const tagsByTask = new Map<string, string[]>();
	for (const { taskId, tag } of tags) tagsByTask.set(taskId, [...(tagsByTask.get(taskId) ?? []), tag]);

	// Resolve the title of each linked note so a task can show, and be searched by, where it came from.
	const linkedNoteIds = [...new Set(openTasks.map((task) => task.noteId).filter((id): id is string => !!id))];
	const linkedNotes = linkedNoteIds.length
		? await db.select({ id: notes.id, title: notes.title }).from(notes).where(inArray(notes.id, linkedNoteIds))
		: [];
	const noteTitles = new Map(linkedNotes.map((note) => [note.id, note.title]));

	const openWithTags = openTasks.map((task) => ({
		...task,
		tags: tagsByTask.get(task.id) ?? [],
		unblocksCount: unblocksByTask.get(task.id) ?? 0,
		noteTitle: task.noteId ? noteTitles.get(task.noteId) ?? null : null
	}));

	const grouped = new Map<string, typeof openWithTags>();
	for (const task of openWithTags) {
		const name = projectName(task.project);
		const group = grouped.get(name) ?? [];
		group.push(task);
		grouped.set(name, group);
	}

	const projects = [...grouped.entries()]
		.sort(([a], [b]) => a === 'Inbox' ? -1 : b === 'Inbox' ? 1 : a.localeCompare(b))
		.map(([name, items]) => ({ name, tasks: items }));

	// Titles only: enough for renderMarkdown to turn [[Note title]] in a task description into a link.
	const noteIndex = await db.select({ id: notes.id, title: notes.title }).from(notes).orderBy(desc(notes.updatedAt));

	return {
		notes: noteIndex,
		renderedAt: new Date().toISOString(),
		// Per device on purpose: the work laptop stays in Work without changing what home shows.
		context: parseTaskContext(cookies.get(contextCookie)),
		user: { email: locals.user?.email ?? '' },
		projects,
		projectTaskStats,
		projectColors,
		openCount: openTasks.length,
		completedTasks: completedTasks.map((task) => ({
			...task,
			tags: tagsByTask.get(task.id) ?? []
		}))
	};
};

export const actions: Actions = {
	setProjectColor: async ({ request }) => {
		const formData = await request.formData();
		const project = z.string().trim().min(1).max(100).safeParse(formData.get('project'));
		const color = z.union([z.enum(projectPalette), z.literal('automatic')]).safeParse(formData.get('color'));
		if (!project.success || !color.success) return fail(400, { error: 'Choose a project and a colour from the palette.' });

		const db = getDb();
		const [existing] = await db.select({ id: preferences.id, value: preferences.value }).from(preferences)
			.where(and(isNull(preferences.userId), eq(preferences.key, 'project-colors'))).limit(1);
		const colors = existing?.value && typeof existing.value === 'object' && !Array.isArray(existing.value)
			? { ...existing.value as Record<string, unknown> }
			: {};
		if (color.data === 'automatic') delete colors[project.data];
		else colors[project.data] = color.data;

		if (existing) {
			await db.update(preferences).set({ value: colors, updatedAt: new Date() }).where(eq(preferences.id, existing.id));
		} else if (color.data !== 'automatic') {
			await db.insert(preferences).values({ key: 'project-colors', value: { [project.data]: color.data }, userId: null });
		}
		return { success: true };
	},
	create: async ({ request, setHeaders }) => {
		const requestId = randomUUID();
		const startedAt = performance.now();
		let parseMs = 0;
		let dbInitMs = 0;
		let writeMs = 0;
		let status = 'error';

		try {
			const formData = await request.formData();
			const parsed = readTaskInput(formData);
			parseMs = performance.now() - startedAt;
			if (!parsed.success) {
				status = 'validation_failed';
				return fail(400, { error: parsed.error.issues[0]?.message ?? 'Check the task details.' });
			}

			const dbStartedAt = performance.now();
			const db = getDb();
			dbInitMs = performance.now() - dbStartedAt;
			const id = randomUUID();
			const project = normalizeProjectName(parsed.data.project);
			const insertTask = db.insert(tasks).values({
				id,
				summary: parsed.data.summary,
				project,
				priority: parsed.data.priority,
				dueAt: parsed.data.dueDate,
				description: parsed.data.description || null,
				noteId: parsed.data.noteId,
				userId: null
			}).returning();
			let createdTask: typeof tasks.$inferSelect;

			const writeStartedAt = performance.now();
			if (parsed.data.tags.length) {
				const [createdTasks] = await db.batch([
					insertTask,
					db.insert(taskTags).values(parsed.data.tags.map((tag) => ({ taskId: id, tag })))
				]);
				[createdTask] = createdTasks;
			} else {
				[createdTask] = await insertTask;
			}
			writeMs = performance.now() - writeStartedAt;
			await registerProject(db, project);
			status = 'success';
			return {
				success: true,
				task: { ...createdTask, tags: parsed.data.tags, unblocksCount: 0 }
			};
		} finally {
			const totalMs = performance.now() - startedAt;
			const format = (duration: number) => duration.toFixed(1);
			setHeaders({
				'Server-Timing': `parse;dur=${format(parseMs)}, db_init;dur=${format(dbInitMs)}, db_write;dur=${format(writeMs)}, total;dur=${format(totalMs)}`
			});
			console.info('[task-create]', JSON.stringify({
				requestId,
				status,
				parseMs: Number(format(parseMs)),
				dbInitMs: Number(format(dbInitMs)),
				dbWriteMs: Number(format(writeMs)),
				totalMs: Number(format(totalMs))
			}));
		}
	},

	edit: async ({ request }) => {
		const formData = await request.formData();
		const id = z.string().uuid().safeParse(formData.get('id'));
		const parsed = readTaskInput(formData);
		if (!id.success) return fail(400, { error: 'That task could not be found.' });
		if (!parsed.success) return fail(400, { error: parsed.error.issues[0]?.message ?? 'Check the task details.' });

		const db = getDb();
		const [existing] = await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.id, id.data), isNull(tasks.userId)));
		if (!existing) return fail(404, { error: 'That task could not be found.' });
		const project = normalizeProjectName(parsed.data.project);
		const updateTask = db.update(tasks).set({
			summary: parsed.data.summary,
			project,
			priority: parsed.data.priority,
			dueAt: parsed.data.dueDate,
			description: parsed.data.description || null,
			noteId: parsed.data.noteId,
			updatedAt: new Date()
		}).where(and(eq(tasks.id, id.data), isNull(tasks.userId)));
		const clearTags = db.delete(taskTags).where(eq(taskTags.taskId, id.data));
		if (parsed.data.tags.length) {
			await db.batch([updateTask, clearTags, db.insert(taskTags).values(parsed.data.tags.map((tag) => ({ taskId: id.data, tag })))]);
		} else await db.batch([updateTask, clearTags]);
		await registerProject(db, project);
		return { success: true };
	},

	/**
	 * Unregisters a project. Notes in it fall back to Unfiled through the folder_path foreign key's
	 * ON DELETE SET NULL; tasks keep their project text, because clearing it would sweep real work
	 * into Inbox with no way back. The project reappears in the list while any task still names it.
	 */
	deleteProject: async ({ request }) => {
		const formData = await request.formData();
		const name = z.string().trim().min(1).max(100).safeParse(formData.get('project'));
		if (!name.success) return fail(400, { error: 'Choose a project to remove.' });

		const db = getDb();
		const [{ total: taskCount } = { total: 0 }] = await db.select({ total: count() }).from(tasks)
			.where(and(isNull(tasks.userId), eq(tasks.project, name.data)));
		await db.delete(noteFolders).where(eq(noteFolders.path, name.data));
		return { success: true, project: name.data, taskCount };
	},

	setDue: async ({ request }) => {
		const formData = await request.formData();
		const id = z.string().uuid().safeParse(formData.get('id'));
		const dueDate = z.string().refine((value) => !value || value === 'none' || validDate(value), 'Choose a valid due date.').safeParse(formData.get('dueDate'));
		if (!id.success || !dueDate.success) return fail(400, { error: 'That due date could not be set.' });

		const cleared = !dueDate.data || dueDate.data === 'none';
		const [updated] = await getDb().update(tasks).set({
			dueAt: cleared ? null : new Date(`${dueDate.data}T00:00:00.000Z`),
			updatedAt: new Date()
		}).where(and(eq(tasks.id, id.data), isNull(tasks.userId), eq(tasks.completed, false))).returning({ id: tasks.id });
		if (!updated) return fail(404, { error: 'That open task could not be found.' });
		return { success: true, id: updated.id, dueDate: cleared ? null : dueDate.data };
	},

	setPriority: async ({ request }) => {
		const formData = await request.formData();
		const id = z.string().uuid().safeParse(formData.get('id'));
		const priority = z.enum(priorities).safeParse(formData.get('priority'));
		if (!id.success || !priority.success) return fail(400, { error: 'That priority could not be set.' });

		const [updated] = await getDb().update(tasks).set({
			priority: priority.data,
			updatedAt: new Date()
		}).where(and(eq(tasks.id, id.data), isNull(tasks.userId), eq(tasks.completed, false))).returning({ id: tasks.id });
		if (!updated) return fail(404, { error: 'That open task could not be found.' });
		return { success: true, id: updated.id, priority: priority.data };
	},

	toggle: async ({ request }) => {
		const formData = await request.formData();
		const id = z.string().uuid().safeParse(formData.get('id'));
		const completed = z.enum(['true', 'false']).safeParse(formData.get('completed'));
		if (!id.success || !completed.success) return fail(400, { error: 'That task could not be updated.' });

		const isCompleted = completed.data === 'true';
		await getDb().update(tasks).set({
			completed: isCompleted,
			completedAt: isCompleted ? new Date() : null,
			updatedAt: new Date()
		}).where(and(eq(tasks.id, id.data), isNull(tasks.userId)));
		return { success: true };
	},
	setInProgress: async ({ request }) => {
		const formData = await request.formData();
		const id = z.string().uuid().safeParse(formData.get('id'));
		const inProgress = z.enum(['true', 'false']).safeParse(formData.get('inProgress'));
		if (!id.success || !inProgress.success) return fail(400, { error: 'That task could not be updated.' });

		await getDb().update(tasks).set({
			startedAt: inProgress.data === 'true' ? new Date() : null,
			updatedAt: new Date()
		}).where(and(eq(tasks.id, id.data), eq(tasks.completed, false), isNull(tasks.userId)));
		return { success: true };
	}
};
