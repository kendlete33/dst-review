import { error, fail, redirect } from '@sveltejs/kit';
import { createExercise } from '$lib/server/exercise-store';
import { exerciseActionFailure, exerciseSubmittedValues, exerciseReturnPath, parseExerciseForm } from '$lib/server/exercise-page';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url, setHeaders }) => {
	if (!locals.user) error(401, 'Sign in to create an exercise.');
	setHeaders({ 'Cache-Control': 'no-store' });
	return { returnTo: exerciseReturnPath(url.searchParams.get('returnTo')) };
};
export const actions: Actions = {
	default: async ({ locals, request }) => {
		if (!locals.user) error(401, 'Sign in to create an exercise.');
		const form = await request.formData();
		const result = parseExerciseForm(form);
		if (!result.success) return fail(400, { message: 'Check the highlighted exercise details.', fieldErrors: result.error.flatten().fieldErrors, values: exerciseSubmittedValues(form) });
		let exercise;
		try { exercise = await createExercise(locals.user.id, result.data); }
		catch (cause) { return exerciseActionFailure(cause); }
		const returnTo = exerciseReturnPath(typeof form.get('returnTo') === 'string' ? String(form.get('returnTo')) : null);
		if (returnTo) redirect(303, `${returnTo}?exerciseId=${exercise.id}`);
		redirect(303, `/exercises/${exercise.id}?created=1`);
	}
};
