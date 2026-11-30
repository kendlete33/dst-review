import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { EMPTY_NOTE_DOCUMENT, extractPlainText } from '../note-document.ts';

export { extractPlainText } from '../note-document.ts';

const title = z.string().trim().min(1, 'Give the note a title.').max(200, 'Keep the title under 200 characters.');
const MAX_DOCUMENT_BYTES = 200_000;
const MAX_DOCUMENT_DEPTH = 48;
const MAX_DOCUMENT_NODES = 10_000;
export const EMPTY_DOCUMENT = EMPTY_NOTE_DOCUMENT;
const folderPath = z.union([
 z.string().max(80).refine((value) => !/[\\/\x00-\x1f]/.test(value), 'Directory names cannot include slashes or control characters.'),
 z.null()
]).transform((value) => value || null);

const jsonValue: z.ZodType<unknown> = z.lazy(() => z.union([
 z.string(), z.number().finite(), z.boolean(), z.null(), z.array(jsonValue), z.record(z.string(), jsonValue)
]));
const body = z.record(z.string(), jsonValue).superRefine((document, context) => {
 if (document.type !== 'doc') context.addIssue({ code: 'custom', message: 'The note body must be a ProseMirror document.' });
 let nodeCount = 0;
 function inspect(value: unknown, depth: number): void {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) { for (const child of value) inspect(child, depth); return; }
  nodeCount += 1;
  if (depth > MAX_DOCUMENT_DEPTH) context.addIssue({ code: 'custom', message: 'The note is nested too deeply.' });
  if (nodeCount > MAX_DOCUMENT_NODES) context.addIssue({ code: 'custom', message: 'The note contains too many document elements.' });
  const node = value as Record<string, unknown>;
  if (node.type !== undefined && typeof node.type !== 'string') context.addIssue({ code: 'custom', message: 'Document element types must be strings.' });
  for (const key of ['content', 'marks']) {
   if (node[key] === undefined) continue;
   if (!Array.isArray(node[key])) context.addIssue({ code: 'custom', message: `Document ${key} must be an array.` });
   else for (const child of node[key]) inspect(child, depth + 1);
  }
 }
 inspect(document, 0);
 if (Buffer.byteLength(JSON.stringify(document), 'utf8') > MAX_DOCUMENT_BYTES) context.addIssue({ code: 'custom', message: 'Keep the note under 200,000 bytes.' });
});
const createSchema = z.strictObject({ title, body: body.default(EMPTY_DOCUMENT), folderPath: folderPath.optional().default(null) });
const patchSchema = z.strictObject({ title: title.optional(), body: body.optional(), folderPath: folderPath.optional() })
 .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.');

export function hasValidNotesApiToken(authorization: string | null, configuredToken: string | undefined): boolean {
 if (!configuredToken || configuredToken.length < 32 || !authorization) return false;
 const match = /^Bearer ([^\s]+)$/i.exec(authorization);
 if (!match) return false;
 const supplied = createHash('sha256').update(match[1]).digest();
 const expected = createHash('sha256').update(configuredToken).digest();
 return timingSafeEqual(supplied, expected);
}

export function isNotesApiPath(pathname: string): boolean {
 return pathname === '/api/v1/notes' || pathname.startsWith('/api/v1/notes/');
}

export function guardNotesApiRequest(
 request: Request,
 pathname: string,
 configuredToken: string | undefined,
 databaseConfigured: boolean
): Response | null {
 if (!isNotesApiPath(pathname)) return null;
 const headers = { 'Cache-Control': 'no-store' };
 if (!databaseConfigured || !configuredToken || configuredToken.length < 32) {
  return Response.json({ error: 'Notes API is not configured.' }, { status: 503, headers });
 }
 if (!hasValidNotesApiToken(request.headers.get('authorization'), configuredToken)) {
  return Response.json({ error: 'Unauthorized.' }, {
   status: 401,
   headers: { ...headers, 'WWW-Authenticate': 'Bearer realm="notes"' }
  });
 }
 return null;
}

export function parseCreateNote(input: unknown) {
 return createSchema.safeParse(input);
}

export function parsePatchNote(input: unknown) {
 return patchSchema.safeParse(input);
}

export function parseNoteDocument(input: unknown) {
 return body.safeParse(input);
}
