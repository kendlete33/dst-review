import { WHATSAPP_WEBHOOK_PATH } from './whatsapp.ts';

/** Replaces SvelteKit's global form CSRF check, preserving it outside the signed webhook. */
export function guardFormOrigin(request: Request, url: URL): Response | null {
	if (request.method === 'POST' && url.pathname === WHATSAPP_WEBHOOK_PATH) return null;
	const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
	const formTypes = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain', 'application/x-sveltekit-formdata'];
	if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) &&
		formTypes.includes(contentType ?? '') && request.headers.get('origin') !== url.origin) {
		const message = `Cross-site ${request.method} form submissions are forbidden`;
		const options = { status: 403, headers: { 'Cache-Control': 'no-store' } };
		return request.headers.get('accept') === 'application/json'
			? Response.json({ message }, options) : new Response(message, options);
	}
	return null;
}
