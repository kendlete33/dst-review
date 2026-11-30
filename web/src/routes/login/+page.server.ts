import { isWorkoutHost } from '$lib/host-routing';
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.user) throw redirect(303, '/');
	const next = url.searchParams.get('next') ?? '/';
	// Backslashes and control characters can be normalized into an external URL by browsers.
	const safeNext = next.startsWith('/') && !next.startsWith('//') && !/[\\\x00-\x1f\x7f]/.test(next) ? next : '/';
	return { next: safeNext, workoutApp: isWorkoutHost(url) };
};
