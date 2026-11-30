import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { WorkoutStoreError } from './workout-db';
import { exerciseCreateSchema } from './workout-input';

export function exerciseReturnPath(value: string | null): string | null {
	if (!value) return null;
	return /^\/(?:workouts\/)?[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ? value : null;
}
export const validExerciseId = (value: string) => z.string().uuid().safeParse(value).success;
export function exerciseFormValues(form: FormData) {
	const string = (key: string) => typeof form.get(key) === 'string' ? String(form.get(key)) : '';
	const labels = (key: string) => string(key).split(/[,\n]/).map((value) => value.trim()).filter(Boolean);
	const number = (key: string) => string(key).trim() === '' ? null : Number(string(key));
	return { name: string('name'), trackingMode: string('trackingMode'), instructions: string('instructions'), aliases: labels('aliases'), cues: labels('cues'), equipment: labels('equipment'), category: string('category'), tags: labels('tags'), notes: string('notes'), defaultSetCount: number('defaultSetCount'), defaultReps: number('defaultReps'), defaultWeight: number('defaultWeight'), defaultDurationSeconds: number('defaultDurationSeconds'), defaultDistance: number('defaultDistance'), weightUnit: 'kg', distanceUnit: 'm', durationUnit: 's', images: [] };
}
export function exerciseSubmittedValues(form: FormData): Record<string, string> {
	const keys = ['name', 'trackingMode', 'instructions', 'aliases', 'cues', 'equipment', 'category', 'tags', 'notes', 'defaultSetCount', 'defaultReps', 'defaultWeight', 'defaultDurationSeconds', 'defaultDistance'];
	return Object.fromEntries(keys.map((key) => [key, typeof form.get(key) === 'string' ? String(form.get(key)) : '']));
}
export function parseExerciseForm(form: FormData) { return exerciseCreateSchema.safeParse(exerciseFormValues(form)); }
export function exerciseActionFailure(cause: unknown) {
	if (cause instanceof z.ZodError) return fail(400, { message: cause.issues[0]?.message ?? 'Check the image details.' });
	if (cause instanceof WorkoutStoreError) return fail(cause.code === 'not_found' ? 404 : cause.code === 'conflict' ? 409 : 400, { message: cause.message });
	throw cause;
}
