import { error, fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { listTemplates } from '$lib/server/template-store';
import { countCompletedWorkoutsSince, createWorkout, listWorkoutDetails, startWorkoutFromTemplate } from '$lib/server/workout-store';
import { templateActionFailure } from '$lib/server/template-page';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	setHeaders({ 'Cache-Control': 'no-store' });
	if (!locals.user) error(401, 'Sign in to view your workouts.');
	const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
	const [active, recent, templates, workoutsLast7Days] = await Promise.all([
		listWorkoutDetails(locals.user.id, { status: 'active', limit: 3 }),
		listWorkoutDetails(locals.user.id, { status: 'completed', limit: 5 }),
		listTemplates(locals.user.id),
		countCompletedWorkoutsSince(locals.user.id, sevenDaysAgo)
	]);
	return { active, recent, templates, workoutsLast7Days };
};

export const actions: Actions = {
	blank: async ({ locals, setHeaders }) => {
		setHeaders({ 'Cache-Control': 'no-store' });
		if (!locals.user) error(401, 'Sign in to start a workout.');
		let workout;
		try { workout = await createWorkout(locals.user.id, { startedAt: new Date() }); }
		catch (cause) { return templateActionFailure(cause); }
		redirect(303, `/${workout.id}`);
	},
	start: async ({ locals, request, setHeaders }) => {
		setHeaders({ 'Cache-Control': 'no-store' });
		if (!locals.user) error(401, 'Sign in to start a workout.');
		const form = await request.formData();
		const templateId = z.string().uuid().safeParse(form.get('templateId'));
		if (!templateId.success) return fail(400, { message: 'Choose a template to start.', success: false });
		let workout;
		try { workout = await startWorkoutFromTemplate(locals.user.id, templateId.data, new Date()); }
		catch (cause) { return templateActionFailure(cause); }
		redirect(303, `/${workout.id}`);
	}
};
