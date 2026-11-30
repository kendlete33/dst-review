import { building } from '$app/environment';
import { env } from '$env/dynamic/private';
import { getAuth, isAllowedAppOrigin } from '$lib/server/auth';
import { isWorkoutHost } from '$lib/host-routing';
import { guardNotesApiRequest, isNotesApiPath } from '$lib/server/notes-api';
import { guardTasksApiRequest, isTasksApiPath } from '$lib/server/tasks-api';
import { WHATSAPP_WEBHOOK_PATH } from '$lib/server/whatsapp';
import { guardFormOrigin } from '$lib/server/form-origin';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import type { Handle } from '@sveltejs/kit';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.session = null;
	event.locals.user = null;

	if (!building && !isAllowedAppOrigin(event.url)) {
		return new Response('Unknown application host.', { status: 421, headers: { 'Cache-Control': 'no-store' } });
	}
	// The internal namespace is reserved for the workout hostname.
	if (!building && !isWorkoutHost(event.url) &&
		(event.url.pathname === '/workouts' || event.url.pathname.startsWith('/workouts/'))) {
		return new Response('Not found', { status: 404 });
	}

	const formOriginError = guardFormOrigin(event.request, event.url);
	if (formOriginError) return formOriginError;
	if (building || event.url.pathname.startsWith('/health/')) return resolve(event);
	// This exact endpoint authenticates using Twilio's signature and sender allowlist.
	if (event.url.pathname === WHATSAPP_WEBHOOK_PATH) return resolve(event);
	const notesApiGuard = guardNotesApiRequest(event.request, event.url.pathname, env.NOTES_API_TOKEN, Boolean(env.DATABASE_URL));
	if (notesApiGuard) return notesApiGuard;
	if (isNotesApiPath(event.url.pathname)) {
		return resolve(event);
	}
	const tasksApiGuard = guardTasksApiRequest(event.request, event.url.pathname, env.TASKS_API_TOKEN, Boolean(env.DATABASE_URL));
	if (tasksApiGuard) return tasksApiGuard;
	if (isTasksApiPath(event.url.pathname)) return resolve(event);

	const authPath = event.url.pathname.startsWith('/api/auth/');
	const loginPath = event.url.pathname === '/login';
	const authConfigured = Boolean(
		env.DATABASE_URL && env.BETTER_AUTH_SECRET && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
	);

	if (!authConfigured) {
		if (authPath) return new Response('Authentication is not configured.', { status: 503 });
		if (loginPath) return resolve(event);
		const redirectTo = new URL('/login', event.url);
		redirectTo.searchParams.set('next', event.url.pathname + event.url.search);
		return Response.redirect(redirectTo, 303);
	}

	const auth = await getAuth(event.url);
	const session = await auth.api.getSession({ headers: event.request.headers });
	event.locals.session = session?.session ?? null;
	event.locals.user = session?.user ?? null;

	if (!session && !authPath && !loginPath) {
		if (event.url.pathname.startsWith('/api/')) {
			return new Response('Unauthorized', { status: 401 });
		}
		const redirectTo = new URL('/login', event.url);
		redirectTo.searchParams.set('next', event.url.pathname + event.url.search);
		return Response.redirect(redirectTo, 303);
	}

	return svelteKitHandler({ event, resolve, auth, building });
};

export const handleError = ({ error }: { error: unknown }) => {
	console.error('Request failed', error);
};
