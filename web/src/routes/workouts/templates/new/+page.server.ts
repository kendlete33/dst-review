import { fail, redirect } from '@sveltejs/kit';
import { listExercises } from '$lib/server/exercise-store';
import { createTemplate } from '$lib/server/template-store';
import { parseTemplateForm, templateActionFailure, templateOwner } from '$lib/server/template-page';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	const ownerId = templateOwner(locals);
	setHeaders({ 'Cache-Control': 'no-store' });
	return { exercises: await listExercises(ownerId) };
};
export const actions: Actions = {
	default: async ({ locals, request }) => {
		const ownerId = templateOwner(locals);
		const result = parseTemplateForm(await request.formData());
		if (!result.success) return fail(400, { message: 'Check the template details.', errors: result.errors });
		let template;
		try { template = await createTemplate(ownerId, result.data); }
		catch (cause) { return templateActionFailure(cause); }
		redirect(303, `/templates/${template.id}?created=1`);
	}
};
