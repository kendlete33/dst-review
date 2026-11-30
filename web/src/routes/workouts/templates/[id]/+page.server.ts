import { error, fail, redirect } from '@sveltejs/kit';
import { listExercises } from '$lib/server/exercise-store';
import { archiveTemplate, getTemplate, updateTemplate } from '$lib/server/template-store';
import { startWorkoutFromTemplate } from '$lib/server/workout-store';
import { parseTemplateForm, templateActionFailure, templateOwner } from '$lib/server/template-page';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, url, setHeaders }) => {
	const ownerId = templateOwner(locals, params.id);
	setHeaders({ 'Cache-Control': 'no-store' });
	const template = await getTemplate(ownerId, params.id);
	if (!template) error(404, 'Template not found.');
	return { template, exercises: await listExercises(ownerId), created: url.searchParams.get('created') === '1' };
};
export const actions: Actions = {
	save: async ({ locals, params, request }) => {
		const ownerId = templateOwner(locals, params.id);
		const result = parseTemplateForm(await request.formData());
		if (!result.success) return fail(400, { message: 'Check the template details.', errors: result.errors });
		try { await updateTemplate(ownerId, params.id, result.data); return { message: 'Template saved.', success: true }; }
		catch (cause) { return templateActionFailure(cause); }
	},
	start: async ({ locals, params }) => {
		const ownerId = templateOwner(locals, params.id);
		let workout;
		try { workout = await startWorkoutFromTemplate(ownerId, params.id, new Date()); }
		catch (cause) { return templateActionFailure(cause); }
		redirect(303, `/${workout.id}`);
	},
	archive: async ({ locals, params, request }) => {
		const ownerId = templateOwner(locals, params.id);
		const form = await request.formData();
		if (form.get('confirm') !== 'yes') return fail(400, { message: 'Confirm the template archive.' });
		try { await archiveTemplate(ownerId, params.id); }
		catch (cause) { return templateActionFailure(cause); }
		redirect(303, '/templates?archived=1');
	},
	restore: async ({ locals, params }) => {
		const ownerId = templateOwner(locals, params.id);
		try { await archiveTemplate(ownerId, params.id, false); return { message: 'Template restored.', success: true }; }
		catch (cause) { return templateActionFailure(cause); }
	}
};
