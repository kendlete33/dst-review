import { desc, eq, isNull } from 'drizzle-orm';
import { getDb } from '$lib/server/db';
import { noteFolders, notes } from '$lib/server/db/schema';
import { extractPlainText, parseCreateNote } from '$lib/server/notes-api';
import type { RequestHandler } from './$types';

const headers = { 'Cache-Control': 'no-store' };

export const GET: RequestHandler = async ({ url }) => {
 const folder = url.searchParams.get('folder');
 const rows = await getDb().select({
  id: notes.id, title: notes.title, folderPath: notes.folderPath, body: notes.body,
  createdAt: notes.createdAt, updatedAt: notes.updatedAt
 }).from(notes).where(
  folder === null ? undefined : folder === '' ? isNull(notes.folderPath) : eq(notes.folderPath, folder)
 ).orderBy(desc(notes.updatedAt));
 return Response.json({ notes: rows.map(({ body, ...note }) => ({ ...note, preview: extractPlainText(body).slice(0, 140) })) }, { headers });
};

export const POST: RequestHandler = async ({ request }) => {
 if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
  return Response.json({ error: 'Send a JSON body.' }, { status: 415, headers });
 }
 let input: unknown;
 try { input = await request.json(); } catch { return Response.json({ error: 'Invalid JSON.' }, { status: 400, headers }); }
 const parsed = parseCreateNote(input);
 if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? 'Invalid note.' }, { status: 400, headers });
 if (parsed.data.folderPath) {
  const [folder] = await getDb().select({ path: noteFolders.path }).from(noteFolders).where(eq(noteFolders.path, parsed.data.folderPath));
  if (!folder) return Response.json({ error: 'Choose an existing directory.' }, { status: 400, headers });
 }
 const [created] = await getDb().insert(notes).values(parsed.data).returning();
 return Response.json({ note: created }, { status: 201, headers: { ...headers, Location: `/api/v1/notes/${created.id}` } });
};
