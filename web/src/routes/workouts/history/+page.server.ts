import { error } from '@sveltejs/kit';
import { listWorkoutDetails } from '$lib/server/workout-store';
import type { PageServerLoad } from './$types';

const pageSize = 20;
export const load: PageServerLoad = async ({ locals, url, setHeaders }) => {
	setHeaders({ 'Cache-Control': 'no-store' });
	if (!locals.user) error(401, 'Sign in to view workout history.');
	const requestedStatus = url.searchParams.get('status');
	const status = requestedStatus === 'active' || requestedStatus === 'all' ? requestedStatus : 'completed';
	const requestedPage = Number(url.searchParams.get('page') ?? '1');
	const currentPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 50_000 ? requestedPage : 1;
	const rows = await listWorkoutDetails(locals.user.id, { status: status === 'all' ? undefined : status, limit: pageSize + 1, offset: (currentPage - 1) * pageSize });
	return { workouts: rows.slice(0, pageSize), status, currentPage, hasNext: rows.length > pageSize, openedAt: new Date() };
};
