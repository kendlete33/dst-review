import { error, fail, redirect } from '@sveltejs/kit';
import { archiveExercise, getExercise, updateExercise } from '$lib/server/exercise-store';
import { addExternalExerciseImage, moveExerciseImage, removeExerciseImage, updateExerciseImage } from '$lib/server/workout-media';
import { exerciseActionFailure, exerciseSubmittedValues, parseExerciseForm, validExerciseId } from '$lib/server/exercise-page';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url, setHeaders }) => {
	if (!locals.user) error(401, 'Sign in to view an exercise.');
	setHeaders({ 'Cache-Control': 'no-store' });
	if (!validExerciseId(params.id)) error(404, 'Exercise not found.');
	const exercise = await getExercise(locals.user.id, params.id);
	if (!exercise) error(404, 'Exercise not found.');
	return { exercise, created: url.searchParams.get('created') === '1' };
};
function owner(locals: App.Locals, id: string) {
	if (!locals.user) error(401, 'Sign in to edit an exercise.');
	if (!validExerciseId(id)) error(404, 'Exercise not found.');
	return locals.user.id;
}
export const actions: Actions = {
	save: async ({ locals, params, request }) => {
		const ownerId = owner(locals, params.id);
		const submitted = await request.formData();
		const result = parseExerciseForm(submitted);
		if (!result.success) return fail(400, { message: 'Check the highlighted exercise details.', fieldErrors: result.error.flatten().fieldErrors, values: exerciseSubmittedValues(submitted) });
		try { await updateExercise(ownerId, params.id, result.data); return { message: 'Exercise saved.' }; }
		catch (cause) { return exerciseActionFailure(cause); }
	},
	archive: async ({ locals, params }) => {
		try { await archiveExercise(owner(locals, params.id), params.id); }
		catch (cause) { return exerciseActionFailure(cause); }
		redirect(303, '/exercises');
	},
	restore: async ({ locals, params }) => {
		try { await archiveExercise(owner(locals, params.id), params.id, false); return { message: 'Exercise restored.' }; }
		catch (cause) { return exerciseActionFailure(cause); }
	},
	addImage: async ({ locals, params, request }) => {
		try { await addExternalExerciseImage(owner(locals, params.id), params.id, await request.formData()); return { message: 'Image link added.' }; }
		catch (cause) { return exerciseActionFailure(cause); }
	},
	imageMetadata: async ({ locals, params, request }) => {
		const ownerId = owner(locals, params.id); const form = await request.formData(); const id = String(form.get('imageId') ?? '');
		if (!validExerciseId(id)) return fail(404, { message: 'Image not found.' });
		try { await updateExerciseImage(ownerId, params.id, id, form); return { message: 'Image details saved.' }; }
		catch (cause) { return exerciseActionFailure(cause); }
	},
	moveImage: async ({ locals, params, request }) => {
		const ownerId = owner(locals, params.id); const form = await request.formData(); const id = String(form.get('imageId') ?? ''); const direction = form.get('direction');
		if (!validExerciseId(id) || (direction !== 'up' && direction !== 'down')) return fail(400, { message: 'Choose an image and direction.' });
		try { await moveExerciseImage(ownerId, params.id, id, direction); return { message: 'Image order saved.' }; }
		catch (cause) { return exerciseActionFailure(cause); }
	},
	removeImage: async ({ locals, params, request }) => {
		const ownerId = owner(locals, params.id); const form = await request.formData(); const id = String(form.get('imageId') ?? '');
		if (!validExerciseId(id) || form.get('confirm') !== 'yes') return fail(400, { message: 'Confirm the image removal.' });
		try { await removeExerciseImage(ownerId, params.id, id); return { message: 'Image removed.' }; }
		catch (cause) { return exerciseActionFailure(cause); }
	}
};
