import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { getDb } from '$lib/server/db';
import { notes, taskTags, tasks } from '$lib/server/db/schema';
import { parseCreateTask } from '$lib/server/tasks-api';
import type { RequestHandler } from './$types';

const headers = { 'Cache-Control': 'no-store' };

export const GET: RequestHandler = async ({ url }) => {
 const completed = url.searchParams.get('completed');
 if (completed !== null && completed !== 'true' && completed !== 'false') {
  return Response.json({ error: 'Use completed=true or completed=false.' }, { status: 400, headers });
 }
 // The reverse lookup: every task that came out of one note.
 const noteId = url.searchParams.get('noteId');
 if (noteId !== null && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(noteId)) {
  return Response.json({ error: 'Use noteId=<uuid>.' }, { status: 400, headers });
 }
 const db = getDb();
 const rows = await db.select().from(tasks).where(and(
  isNull(tasks.userId),
  completed === null ? undefined : eq(tasks.completed, completed === 'true'),
  noteId === null ? undefined : eq(tasks.noteId, noteId)
 )).orderBy(desc(tasks.createdAt));
 const tagRows = rows.length ? await db.select().from(taskTags).where(inArray(taskTags.taskId, rows.map((task) => task.id))) : [];
 const tagsByTask = new Map<string, string[]>();
 for (const { taskId, tag } of tagRows) tagsByTask.set(taskId, [...(tagsByTask.get(taskId) ?? []), tag]);
 return Response.json({ tasks: rows.map((task) => ({ ...task, tags: tagsByTask.get(task.id) ?? [] })) }, { headers });
};

export const POST: RequestHandler = async ({ request }) => {
 if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
  return Response.json({ error: 'Send a JSON body.' }, { status: 415, headers });
 }
 let input: unknown;
 try { input = await request.json(); } catch { return Response.json({ error: 'Invalid JSON.' }, { status: 400, headers }); }
 const parsed = parseCreateTask(input);
 if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? 'Invalid task.' }, { status: 400, headers });

 const db = getDb();
 if (parsed.data.noteId) {
  const [note] = await db.select({ id: notes.id }).from(notes).where(eq(notes.id, parsed.data.noteId));
  if (!note) return Response.json({ error: 'That note could not be found.' }, { status: 400, headers });
 }
 const { tags, ...values } = parsed.data;
 const id = randomUUID();
 const insert = db.insert(tasks).values({ ...values, id, userId: null, completedAt: values.completed ? new Date() : null });
 if (tags.length) {
  await db.batch([insert, db.insert(taskTags).values(tags.map((tag) => ({ taskId: id, tag })))]);
 } else await insert;
 const [created] = await db.select().from(tasks).where(eq(tasks.id, id));
 return Response.json({ task: { ...created, tags } }, {
  status: 201, headers: { ...headers, Location: `/api/v1/tasks/${id}` }
 });
};
