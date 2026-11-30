import { z } from 'zod';
import { validDate } from '../task-input.ts';
import { hasValidNotesApiToken } from './notes-api.ts';

const summary = z.string().trim().min(1, 'Add a task summary.').max(500, 'Keep the summary under 500 characters.');
const project = z.union([z.string().trim().max(100), z.null()]).transform((value) => value || null);
const priority = z.enum(['P0', 'P1', 'P2', 'P3']);
const dueDate = z.union([z.string().refine(validDate, 'Choose a valid due date.'), z.null()])
 .transform((value) => value ? new Date(`${value}T00:00:00.000Z`) : null);
const description = z.union([z.string().max(50_000), z.null()]).transform((value) => value || null);
/** The note a task came out of. Agents use GET /api/v1/tasks?noteId=<uuid> for the reverse lookup. */
const noteId = z.union([z.string().uuid(), z.null()]).transform((value) => value || null);
const tags = z.array(z.string().trim().toLowerCase().regex(/^[\w-]{1,40}$/, 'Tags can use letters, numbers, _ and - (up to 40 characters).'))
 .max(20, 'Use up to 20 tags.').transform((values) => [...new Set(values)]);

const createSchema = z.strictObject({
 summary,
 project: project.optional().default(null),
 priority: priority.default('P2'),
 dueDate: dueDate.optional().default(null),
 description: description.optional().default(null),
 noteId: noteId.optional().default(null),
 tags: tags.default([]),
 completed: z.boolean().default(false)
}).transform(({ dueDate, ...task }) => ({ ...task, dueAt: dueDate }));

const patchSchema = z.strictObject({
 summary: summary.optional(), project: project.optional(), priority: priority.optional(),
 dueDate: dueDate.optional(), description: description.optional(), noteId: noteId.optional(), tags: tags.optional(), completed: z.boolean().optional()
}).refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update.')
 .transform(({ dueDate, ...task }) => dueDate === undefined ? task : { ...task, dueAt: dueDate });

export function parseCreateTask(input: unknown) {
 return createSchema.safeParse(input);
}

export function parsePatchTask(input: unknown) {
 return patchSchema.safeParse(input);
}

export function isTasksApiPath(pathname: string): boolean {
 return pathname === '/api/v1/tasks' || pathname.startsWith('/api/v1/tasks/');
}

export function guardTasksApiRequest(
 request: Request,
 pathname: string,
 configuredToken: string | undefined,
 databaseConfigured: boolean
): Response | null {
 if (!isTasksApiPath(pathname)) return null;
 const headers = { 'Cache-Control': 'no-store' };
 if (!databaseConfigured || !configuredToken || configuredToken.length < 32) {
  return Response.json({ error: 'Tasks API is not configured.' }, { status: 503, headers });
 }
 if (!hasValidNotesApiToken(request.headers.get('authorization'), configuredToken)) {
  return Response.json({ error: 'Unauthorized.' }, {
   status: 401, headers: { ...headers, 'WWW-Authenticate': 'Bearer realm="tasks"' }
  });
 }
 return null;
}
