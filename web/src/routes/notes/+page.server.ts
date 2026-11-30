import { fail } from '@sveltejs/kit';
import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '$lib/server/db';
import { noteFolders, notes, taskTags, tasks } from '$lib/server/db/schema';
import { chooseNoteId } from '$lib/note-presentation';
import { canRegisterProject, normalizeProjectName } from '$lib/project-registry';
import { parseQuickTask, validDate } from '$lib/task-input';
import { noteTaskCounts } from '$lib/task-note-link';
import { extractPlainText, parseNoteDocument } from '$lib/server/notes-api';

const titleSchema = z.string().trim().min(1, 'Give the note a title.').max(200, 'Keep the title under 200 characters.');
// Both reuse the one registry rule, so a project named here and one named by a task agree.
const folderNameSchema = z.string().transform((name) => normalizeProjectName(name) ?? '')
	.refine(canRegisterProject, 'Project names are up to 80 characters and cannot include slashes or control characters.');
const folderPathSchema = z.string().refine((path) => !path || canRegisterProject(path), 'Choose an existing project.');

async function findFolder(path: string) {
	if (!path) return true;
	const [folder] = await getDb().select({ path: noteFolders.path }).from(noteFolders).where(eq(noteFolders.path, path));
	return Boolean(folder);
}

export const load: PageServerLoad = async ({ url, locals }) => {
	const db = getDb();
	const [folders, noteRows, linkedTasks] = await Promise.all([
		db.select().from(noteFolders).orderBy(asc(noteFolders.path)),
		db.select({ id: notes.id, title: notes.title, folderPath: notes.folderPath, updatedAt: notes.updatedAt, body: notes.body })
			.from(notes).orderBy(desc(notes.updatedAt)),
		db.select().from(tasks).where(and(isNull(tasks.userId), isNotNull(tasks.noteId))).orderBy(desc(tasks.createdAt))
	]);

	const requestedId = z.string().uuid().safeParse(url.searchParams.get('note'));
	const requestedFolder = url.searchParams.get('folder') ?? '';
	const selectedFolder = folders.some((folder) => folder.path === requestedFolder) ? requestedFolder : '';
	const selectedId = chooseNoteId(noteRows, requestedId.success ? requestedId.data : '', selectedFolder);
	const selectedNote = selectedId ? (noteRows.find((n) => n.id === selectedId) ?? null) : null;

	const noteSummaries = noteRows.map(({ id, title, folderPath, updatedAt, body }) => ({
		id,
		title,
		folderPath,
		updatedAt,
		preview: extractPlainText(body).slice(0, 140),
		searchText: extractPlainText(body).slice(0, 5_000)
	}));

	const taskIds = linkedTasks.map((task) => task.id);
	const taskTagRows = taskIds.length ? await db.select().from(taskTags).where(inArray(taskTags.taskId, taskIds)) : [];
	const tagsByTask = new Map<string, string[]>();
	for (const { taskId, tag } of taskTagRows) tagsByTask.set(taskId, [...(tagsByTask.get(taskId) ?? []), tag]);

	return {
		user: { email: locals.user?.email ?? '' },
		folders,
		notes: noteSummaries,
		noteTaskCounts: noteTaskCounts(linkedTasks),
		tasks: linkedTasks.map((task) => ({ ...task, tags: tagsByTask.get(task.id) ?? [] })),
		selectedNote: selectedNote ?? null,
		selectedFolder,
	};
};

export const actions: Actions = {
	createFolder: async ({ request }) => {
		const form = await request.formData();
		const name = folderNameSchema.safeParse(form.get('name'));
		if (!name.success) return fail(400, { error: name.error.issues[0]?.message });
		const path = name.data;
		if (await findFolder(path)) return fail(409, { error: 'That project already exists.' });
		await getDb().insert(noteFolders).values({ path });
		return { success: true, path };
	},
	openNote: async ({ request }) => {
		const form = await request.formData();
		const id = z.string().uuid().safeParse(form.get('id'));
		if (!id.success) return fail(400, { error: 'That note could not be found.' });
		const [note] = await getDb().select({
			id: notes.id,
			title: notes.title,
			body: notes.body,
			folderPath: notes.folderPath,
			updatedAt: notes.updatedAt
		}).from(notes).where(eq(notes.id, id.data));
		if (!note) return fail(404, { error: 'That note could not be found.' });
		return { note: { ...note, updatedAt: note.updatedAt.toISOString() } };
	},
	saveNote: async ({ request }) => {
		const form = await request.formData();
		const rawId = String(form.get('id') ?? '');
		const id = rawId ? z.string().uuid().safeParse(rawId) : null;
		const title = titleSchema.safeParse(form.get('title'));
		let rawBody: unknown;
		try { rawBody = JSON.parse(String(form.get('body') ?? '')); } catch { return fail(400, { error: 'The note document could not be read.' }); }
		const body = parseNoteDocument(rawBody);
		const folder = folderPathSchema.safeParse(form.get('folderPath') ?? '');
		if (id && !id.success) return fail(400, { error: 'That note could not be found.' });
		if (!title.success) return fail(400, { error: title.error.issues[0]?.message });
		if (!body.success) return fail(400, { error: body.error.issues[0]?.message });
		if (!folder.success || !(await findFolder(folder.data))) return fail(400, { error: 'Choose an existing project.' });
		const db = getDb();
		const values = { title: title.data, body: body.data, folderPath: folder.data || null, updatedAt: new Date() };
		const saved = id
			? await db.update(notes).set(values).where(eq(notes.id, id.data)).returning({ id: notes.id, title: notes.title, body: notes.body, folderPath: notes.folderPath, updatedAt: notes.updatedAt })
			: await db.insert(notes).values(values).returning({ id: notes.id, title: notes.title, body: notes.body, folderPath: notes.folderPath, updatedAt: notes.updatedAt });
		if (!saved.length) return fail(404, { error: 'That note could not be found.' });
		return { success: true, note: { ...saved[0], updatedAt: saved[0].updatedAt.toISOString() } };
	},
	/**
	 * Captures a task from inside a note, using the same `@project #tag P1 due:` grammar as the
	 * tasks page. The note must already be saved; a draft has no id to link to.
	 */
	createTask: async ({ request }) => {
		const form = await request.formData();
		const noteId = z.string().uuid().safeParse(form.get('noteId'));
		if (!noteId.success) return fail(400, { error: 'Save the note before adding tasks to it.' });
		const todayInput = String(form.get('today') ?? '');
		const today = validDate(todayInput) ? todayInput : new Date().toISOString().slice(0, 10);

		const db = getDb();
		const [note] = await db.select({ id: notes.id, folderPath: notes.folderPath }).from(notes).where(eq(notes.id, noteId.data));
		if (!note) return fail(404, { error: 'That note could not be found.' });

		// A task captured in a note defaults to that note's project, exactly as the tasks page
		// defaults to the open view's project.
		const parsed = parseQuickTask(String(form.get('quick') ?? ''), today, { project: note.folderPath ?? '' });
		if (parsed.error) return fail(400, { error: parsed.error });
		if (!parsed.summary) return fail(400, { error: 'Add a task summary.' });
		if (parsed.summary.length > 500) return fail(400, { error: 'Keep the summary under 500 characters.' });

		const id = randomUUID();
		const insert = db.insert(tasks).values({
			id,
			summary: parsed.summary,
			project: normalizeProjectName(parsed.project),
			priority: parsed.priority,
			dueAt: parsed.dueDate ? new Date(`${parsed.dueDate}T00:00:00.000Z`) : null,
			noteId: noteId.data,
			userId: null
		}).returning();
		const [created] = parsed.tags.length
			? (await db.batch([insert, db.insert(taskTags).values(parsed.tags.map((tag) => ({ taskId: id, tag })))]))[0]
			: await insert;
		return { success: true, task: { ...created, tags: parsed.tags } };
	},

	/** Completing a task from the note panel, so the panel does not need the tasks page's actions. */
	toggleTask: async ({ request }) => {
		const form = await request.formData();
		const id = z.string().uuid().safeParse(form.get('id'));
		const completed = z.enum(['true', 'false']).safeParse(form.get('completed'));
		if (!id.success || !completed.success) return fail(400, { error: 'That task could not be updated.' });
		const isCompleted = completed.data === 'true';
		await getDb().update(tasks).set({
			completed: isCompleted,
			completedAt: isCompleted ? new Date() : null,
			updatedAt: new Date()
		}).where(and(eq(tasks.id, id.data), isNull(tasks.userId)));
		return { success: true, id: id.data, completed: isCompleted };
	},

	deleteNote: async ({ request }) => {
		const form = await request.formData();
		const id = z.string().uuid().safeParse(form.get('id'));
		if (!id.success) return fail(400, { error: 'That note could not be found.' });
		await getDb().delete(notes).where(eq(notes.id, id.data));
		return { success: true, id: id.data };
	}
};
