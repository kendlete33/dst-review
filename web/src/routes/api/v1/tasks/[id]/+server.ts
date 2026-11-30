import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '$lib/server/db';
import { notes, taskTags, tasks } from '$lib/server/db/schema';
import { parsePatchTask } from '$lib/server/tasks-api';
import type { RequestHandler } from './$types';

const headers = { 'Cache-Control': 'no-store' };
const taskId = (value: string) => z.string().uuid().safeParse(value);
const sharedTask = (id: string) => and(eq(tasks.id, id), isNull(tasks.userId));

export const GET: RequestHandler = async ({ params }) => {
 const id = taskId(params.id);
 if (!id.success) return Response.json({ error: 'Invalid task ID.' }, { status: 400, headers });
 const db = getDb();
 const [task] = await db.select().from(tasks).where(sharedTask(id.data));
 if (!task) return Response.json({ error: 'Task not found.' }, { status: 404, headers });
 const tags = await db.select({ tag: taskTags.tag }).from(taskTags).where(eq(taskTags.taskId, id.data));
 return Response.json({ task: { ...task, tags: tags.map(({ tag }) => tag) } }, { headers });
};

export const PATCH: RequestHandler = async ({ params, request }) => {
 const id = taskId(params.id);
 if (!id.success) return Response.json({ error: 'Invalid task ID.' }, { status: 400, headers });
 if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
  return Response.json({ error: 'Send a JSON body.' }, { status: 415, headers });
 }
 let input: unknown;
 try { input = await request.json(); } catch { return Response.json({ error: 'Invalid JSON.' }, { status: 400, headers }); }
 const parsed = parsePatchTask(input);
 if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? 'Invalid task.' }, { status: 400, headers });

 const db = getDb();
 const [existing] = await db.select().from(tasks).where(sharedTask(id.data));
 if (!existing) return Response.json({ error: 'Task not found.' }, { status: 404, headers });
 if (parsed.data.noteId) {
  const [note] = await db.select({ id: notes.id }).from(notes).where(eq(notes.id, parsed.data.noteId));
  if (!note) return Response.json({ error: 'That note could not be found.' }, { status: 400, headers });
 }
 const { tags, ...changes } = parsed.data;
 const completedAt = changes.completed === undefined ? {} : {
  completedAt: changes.completed ? existing.completedAt ?? new Date() : null
 };
 const update = db.update(tasks).set({ ...changes, ...completedAt, updatedAt: new Date() }).where(sharedTask(id.data));
 if (tags !== undefined) {
  const clear = db.delete(taskTags).where(eq(taskTags.taskId, id.data));
  if (tags.length) await db.batch([update, clear, db.insert(taskTags).values(tags.map((tag) => ({ taskId: id.data, tag })))]);
  else await db.batch([update, clear]);
 } else await update;
 const [task] = await db.select().from(tasks).where(sharedTask(id.data));
 const tagRows = await db.select({ tag: taskTags.tag }).from(taskTags).where(eq(taskTags.taskId, id.data));
 return Response.json({ task: { ...task, tags: tagRows.map(({ tag }) => tag) } }, { headers });
};

export const DELETE: RequestHandler = async ({ params }) => {
 const id = taskId(params.id);
 if (!id.success) return Response.json({ error: 'Invalid task ID.' }, { status: 400, headers });
 const [deleted] = await getDb().delete(tasks).where(sharedTask(id.data)).returning({ id: tasks.id });
 return deleted ? new Response(null, { status: 204, headers }) : Response.json({ error: 'Task not found.' }, { status: 404, headers });
};
