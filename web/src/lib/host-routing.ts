import { env } from '$env/dynamic/public';

/** Only a bare, exact HTTPS hostname is accepted; paths, ports and wildcards are not. */
export function getWorkoutOrigin(): string | undefined {
	const hostname = env.PUBLIC_WORKOUT_HOST?.trim().toLowerCase();
	if (!hostname || !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(hostname)) return undefined;
	try {
		const url = new URL(`https://${hostname}`);
		return url.hostname === hostname ? url.origin : undefined;
	} catch {
		return undefined;
	}
}

export function isWorkoutHost(url: URL): boolean {
	return url.origin === getWorkoutOrigin();
}

export function getWorkoutRoute(url: URL): string | undefined {
	if (!isWorkoutHost(url)) return undefined;
	const path = url.pathname;
	// Auth is shared between both apps. Assets and APIs must retain their real paths.
	if (path === '/login' || path === '/api' || path.startsWith('/api/') ||
		path === '/_app' || path.startsWith('/_app/') || /\.[^/]+$/.test(path)) return undefined;
	if (path === '/workouts' || path.startsWith('/workouts/')) return undefined;
	return path === '/' ? '/workouts' : `/workouts${path}`;
}
