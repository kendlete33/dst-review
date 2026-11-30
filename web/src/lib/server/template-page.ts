import { error, fail } from '@sveltejs/kit';
import { z } from 'zod';
import { WorkoutStoreError } from './workout-db';
import { workoutPlanSchema } from './workout-input';

export function templateOwner(locals: App.Locals, templateId?: string): string {
	if (!locals.user) error(401, 'Sign in to manage templates.');
	if (templateId !== undefined && !z.string().uuid().safeParse(templateId).success) error(404, 'Template not found.');
	return locals.user.id;
}

const fieldLabels: Record<string, string> = { name: 'Template name', notes: 'Notes', trackingMode: 'Tracking', exerciseId: 'Exercise', plannedReps: 'Reps', plannedWeight: 'Weight', plannedDurationSeconds: 'Time', plannedDistance: 'Distance' };
function issueLabel(path: PropertyKey[]): string {
	if (path[0] !== 'items') return fieldLabels[String(path[0])] ?? 'Plan';
	let label = typeof path[1] === 'number' ? `Exercise ${path[1] + 1}` : 'Exercises';
	if (path[2] === 'sets' && typeof path[3] === 'number') label += `, set ${path[3] + 1}`;
	const field = String(path.at(-1));
	return fieldLabels[field] ? `${label}, ${fieldLabels[field].toLowerCase()}` : label;
}

export function parseTemplateForm(form: FormData) {
	const text = (name: string) => typeof form.get(name) === 'string' ? String(form.get(name)) : '';
	let items: unknown;
	try { items = JSON.parse(text('items')); }
	catch { return { success: false as const, errors: ['The exercise plan could not be read. Reload the page and try again.'] }; }
	const result = workoutPlanSchema.safeParse({ name: text('name'), notes: text('notes'), items });
	if (!result.success) return { success: false as const, errors: result.error.issues.map((issue) => `${issueLabel(issue.path)}: ${issue.message}`) };
	if (!result.data.name) return { success: false as const, errors: ['Add a template name.'] };
	return { success: true as const, data: { ...result.data, name: result.data.name } };
}

export function templateActionFailure(cause: unknown) {
	if (cause instanceof z.ZodError) return fail(400, { message: cause.issues[0]?.message ?? 'Check the template details.', success: false });
	if (cause instanceof WorkoutStoreError) return fail(cause.code === 'not_found' ? 404 : cause.code === 'conflict' ? 409 : 400, { message: cause.message, success: false });
	throw cause;
}
