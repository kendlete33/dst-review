import { error, fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { listExercises } from '$lib/server/exercise-store';
import { WorkoutStoreError } from '$lib/server/workout-db';
import { actualActivitySchema, actualSetSchema, parseWorkoutPlan } from '$lib/server/workout-input';
import { completeWorkout, completeWorkoutItem, completeWorkoutSet, discardWorkout, getWorkout, saveWorkoutAsTemplate, uncompleteWorkoutItem, uncompleteWorkoutSet, updateWorkoutPlan } from '$lib/server/workout-store';
import type { Actions, PageServerLoad } from './$types';

function owner(locals: App.Locals, id: string): string {
	if (!locals.user) error(401, 'Sign in to view workouts.');
	if (!z.string().uuid().safeParse(id).success) error(404, 'Workout not found.');
	return locals.user.id;
}
function failure(cause: unknown) {
	if (cause instanceof z.ZodError) return fail(400, { message: cause.issues.map((issue) => `${issue.path.join('.') || 'Workout'}: ${issue.message}`).join(' '), success: false });
	if (cause instanceof WorkoutStoreError) return fail(cause.code === 'not_found' ? 404 : cause.code === 'conflict' ? 409 : 400, { message: cause.message, success: false });
	throw cause;
}
function privateAction(request: Request, setHeaders: (headers: Record<string, string>) => void) {
	if (request.headers.get('accept')?.includes('application/json')) setHeaders({ 'Cache-Control': 'no-store' });
}
function text(form: FormData, name: string): string { const value = form.get(name); return typeof value === 'string' ? value : ''; }
function childId(form: FormData, name: string): string {
	const value = text(form, name);
	if (!z.string().uuid().safeParse(value).success) throw new WorkoutStoreError('not_found', 'Workout entry not found.');
	return value;
}
function json(form: FormData, name: string): unknown {
	try { return JSON.parse(text(form, name)); }
	catch { throw new WorkoutStoreError('invalid', 'The workout details could not be read. Reload and try again.'); }
}

export const load: PageServerLoad = async ({ locals, params, url, setHeaders }) => {
	const ownerId = owner(locals, params.id);
	setHeaders({ 'Cache-Control': 'no-store' });
	const workout = await getWorkout(ownerId, params.id);
	if (!workout || workout.status === 'discarded') error(404, 'Workout not found.');
	const exercises = workout.status === 'active' ? await listExercises(ownerId) : [];
	const selectedExerciseId = exercises.some((exercise) => exercise.id === url.searchParams.get('exerciseId')) ? url.searchParams.get('exerciseId') : null;
	return { workout, exercises, selectedExerciseId };
};

export const actions: Actions = {
	plan: async ({ locals, params, request, setHeaders }) => {
		privateAction(request, setHeaders);
		const ownerId = owner(locals, params.id);
		try {
			const form = await request.formData();
			const parsed = parseWorkoutPlan({ notes: text(form, 'notes'), items: json(form, 'items') });
			if (!parsed.success) return failure(parsed.error);
			return { workout: await updateWorkoutPlan(ownerId, params.id, parsed.data), success: true };
		} catch (cause) { return failure(cause); }
	},
	completeSet: async ({ locals, params, request, setHeaders }) => {
		privateAction(request, setHeaders);
		const ownerId = owner(locals, params.id);
		try { const form = await request.formData(); return { set: await completeWorkoutSet(ownerId, params.id, childId(form, 'setId'), actualSetSchema.parse(json(form, 'actual'))), success: true }; }
		catch (cause) { return failure(cause); }
	},
	undoSet: async ({ locals, params, request, setHeaders }) => {
		privateAction(request, setHeaders);
		const ownerId = owner(locals, params.id);
		try { const form = await request.formData(); return { set: await uncompleteWorkoutSet(ownerId, params.id, childId(form, 'setId')), success: true }; }
		catch (cause) { return failure(cause); }
	},
	completeActivity: async ({ locals, params, request, setHeaders }) => {
		privateAction(request, setHeaders);
		const ownerId = owner(locals, params.id);
		try { const form = await request.formData(); return { item: await completeWorkoutItem(ownerId, params.id, childId(form, 'itemId'), actualActivitySchema.parse(json(form, 'actual'))), success: true }; }
		catch (cause) { return failure(cause); }
	},
	undoActivity: async ({ locals, params, request, setHeaders }) => {
		privateAction(request, setHeaders);
		const ownerId = owner(locals, params.id);
		try { const form = await request.formData(); return { item: await uncompleteWorkoutItem(ownerId, params.id, childId(form, 'itemId')), success: true }; }
		catch (cause) { return failure(cause); }
	},
	template: async ({ locals, params, request, setHeaders }) => {
		privateAction(request, setHeaders);
		const ownerId = owner(locals, params.id);
		try { const form = await request.formData(); const template = await saveWorkoutAsTemplate(ownerId, params.id, text(form, 'name')); return { templateId: template.id, message: 'Saved as a new template. Targets were copied; session results and notes stay in this workout.', success: true }; }
		catch (cause) { return failure(cause); }
	},
	finish: async ({ locals, params, request, setHeaders }) => {
		privateAction(request, setHeaders);
		const ownerId = owner(locals, params.id);
		try { await completeWorkout(ownerId, params.id); } catch (cause) { return failure(cause); }
		redirect(303, `/${params.id}`);
	},
	discard: async ({ locals, params, request, setHeaders }) => {
		privateAction(request, setHeaders);
		const ownerId = owner(locals, params.id);
		const form = await request.formData();
		if (form.get('confirm') !== 'yes') return fail(400, { message: 'Confirm that you want to discard this workout.', success: false });
		try { await discardWorkout(ownerId, params.id); } catch (cause) { return failure(cause); }
		redirect(303, '/');
	}
};
