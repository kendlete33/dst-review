import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { readImageUpload, uploadExerciseImage } from '$lib/server/workout-media';
import { WorkoutStoreError } from '$lib/server/workout-db';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals, url }) => {
	const headers = { 'Cache-Control': 'no-store' };
	if (!locals.user) return json({ message: 'Sign in to upload an image.' }, { status: 401, headers });
	if (request.headers.get('origin') !== url.origin) return json({ message: 'Upload from this app.' }, { status: 403, headers });
	try {
		const form = await readImageUpload(request);
		const exerciseId = z.string().uuid().parse(form.get('exerciseId'));
		const image = await uploadExerciseImage(locals.user.id, exerciseId, form);
		// Never expose the private Blob URL or credential to the browser.
		return json({ id: image.id, url: `/api/workouts/images/${image.id}` }, { status: 201, headers });
	} catch (cause) {
		if (cause instanceof z.ZodError) return json({ message: cause.issues[0]?.message ?? 'Check the image details.' }, { status: 400, headers });
		if (cause instanceof WorkoutStoreError) return json({ message: cause.message }, { status: cause.code === 'not_found' ? 404 : cause.code === 'conflict' ? 409 : 400, headers });
		console.error('Exercise image upload failed', cause);
		return json({ message: 'The image could not be saved. Try again.' }, { status: 500, headers });
	}
};
