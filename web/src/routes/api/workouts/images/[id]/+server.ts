import { serveExerciseImage } from '$lib/server/workout-media';
import { validExerciseId } from '$lib/server/exercise-page';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, params, request }) => {
	if (!locals.user) return new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });
	if (!validExerciseId(params.id)) return new Response('Image not found.', { status: 404, headers: { 'Cache-Control': 'no-store' } });
	return serveExerciseImage(locals.user.id, params.id, request.headers.get('if-none-match') ?? undefined);
};
