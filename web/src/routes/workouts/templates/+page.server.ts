import { redirect } from '@sveltejs/kit';
import { archiveTemplate, listTemplates } from '$lib/server/template-store';
import { createWorkout, startWorkoutFromTemplate } from '$lib/server/workout-store';
import { templateActionFailure, templateOwner } from '$lib/server/template-page';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, setHeaders }) => {
	const ownerId = templateOwner(locals);
	setHeaders({ 'Cache-Control': 'no-store' });
	const archived = url.searchParams.get('archived') === '1';
	return { templates: await listTemplates(ownerId, { archived }), archived };
};

export const actions: Actions = {
	blank: async ({ locals }) => {
		const ownerId = templateOwner(locals);
		let workout;
		try { workout = await createWorkout(ownerId, { startedAt: new Date() }); }
		catch (cause) { return templateActionFailure(cause); }
		redirect(303, `/${workout.id}`);
	},
	start: async ({ locals, request }) => {
		const form = await request.formData();
		const templateId = String(form.get('templateId') ?? '');
		const ownerId = templateOwner(locals, templateId);
		let workout;
		try { workout = await startWorkoutFromTemplate(ownerId, templateId, new Date()); }
		catch (cause) { return templateActionFailure(cause); }
		redirect(303, `/${workout.id}`);
	},
	restore: async ({ locals, request }) => {
		const form = await request.formData();
		const templateId = String(form.get('templateId') ?? '');
		const ownerId = templateOwner(locals, templateId);
		try { await archiveTemplate(ownerId, templateId, false); return { message: 'Template restored.', success: true }; }
		catch (cause) { return templateActionFailure(cause); }
	}
};
