import { error } from '@sveltejs/kit';
import { listExercises } from '$lib/server/exercise-store';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, setHeaders }) => {
	if (!locals.user) error(401, 'Sign in to view exercises.');
	setHeaders({ 'Cache-Control': 'no-store' });
	const search = url.searchParams.get('q')?.slice(0, 200) ?? '';
	const archived = url.searchParams.get('archived') === '1';
	return { exercises: await listExercises(locals.user.id, { search, archived }), search, archived };
};
