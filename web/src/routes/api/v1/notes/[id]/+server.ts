import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '$lib/server/db';
import { noteFolders, notes } from '$lib/server/db/schema';
import { parsePatchNote } from '$lib/server/notes-api';
import type { RequestHandler } from './$types';

const headers = { 'Cache-Control': 'no-store' };

export const GET: RequestHandler = async ({ params }) => {
 const id = z.string().uuid().safeParse(params.id);
 if (!id.success) return Response.json({ error: 'Invalid note ID.' }, { status: 400, headers });
 const [note] = await getDb().select().from(notes).where(eq(notes.id, id.data));
 return note ? Response.json({ note }, { headers }) : Response.json({ error: 'Note not found.' }, { status: 404, headers });
};

export const PATCH: RequestHandler = async ({ params, request }) => {
 const id = z.string().uuid().safeParse(params.id);
 if (!id.success) return Response.json({ error: 'Invalid note ID.' }, { status: 400, headers });
 if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
  return Response.json({ error: 'Send a JSON body.' }, { status: 415, headers });
 }
 let input: unknown;
 try { input = await request.json(); } catch { return Response.json({ error: 'Invalid JSON.' }, { status: 400, headers }); }
 const parsed = parsePatchNote(input);
 if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? 'Invalid note.' }, { status: 400, headers });
 if (parsed.data.folderPath) {
  const [folder] = await getDb().select({ path: noteFolders.path }).from(noteFolders).where(eq(noteFolders.path, parsed.data.folderPath));
  if (!folder) return Response.json({ error: 'Choose an existing directory.' }, { status: 400, headers });
 }
 const [updated] = await getDb().update(notes).set({ ...parsed.data, updatedAt: new Date() }).where(eq(notes.id, id.data)).returning();
 return updated ? Response.json({ note: updated }, { headers }) : Response.json({ error: 'Note not found.' }, { status: 404, headers });
};

export const DELETE: RequestHandler = async ({ params }) => {
 const id = z.string().uuid().safeParse(params.id);
 if (!id.success) return Response.json({ error: 'Invalid note ID.' }, { status: 400, headers });
 const [deleted] = await getDb().delete(notes).where(eq(notes.id, id.data)).returning({ id: notes.id });
 return deleted ? new Response(null, { status: 204, headers }) : Response.json({ error: 'Note not found.' }, { status: 404, headers });
};
