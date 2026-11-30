import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';

// Build first; this catches production-only middleware that handler tests cannot see.
test('production webhook accepts signed Twilio forms while other forms retain CSRF protection', {
	skip: !process.env.WHATSAPP_TEST_PRODUCTION
}, async () => {
	const { Server } = await import(new URL('../.svelte-kit/output/server/index.js', import.meta.url).href);
	const { manifest } = await import(new URL('../.svelte-kit/output/server/manifest-full.js', import.meta.url).href);
	const server = new Server(manifest);
	const url = 'https://dstask.example/api/webhooks/whatsapp';
	const account = `AC${'1'.repeat(32)}`;
	const token = 'local-test-token';
	await server.init({ env: {
		TWILIO_AUTH_TOKEN: token, TWILIO_ACCOUNT_SID: account,
		WHATSAPP_WEBHOOK_URL: url, WHATSAPP_ALLOWED_FROM: 'whatsapp:+447700900001',
		WHATSAPP_TO: 'whatsapp:+14155238886', DATABASE_URL: 'postgresql://unused'
	} });
	const respond = (request: Request) => server.respond(request, { getClientAddress: () => '127.0.0.1' });
	// Invalid task text reaches the real handler and returns guidance without a DB connection.
	const fields = { AccountSid: account, From: 'whatsapp:+447700900001', To: 'whatsapp:+14155238886',
		MessageSid: `SM${'2'.repeat(32)}`, NumMedia: '0', Body: 'Test due:invalid' };
	const payload = url + Object.entries(fields).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([k, v]) => k + v).join('');
	const signature = createHmac('sha1', token).update(payload).digest('base64');
	const signed = await respond(new Request(url, { method: 'POST', body: new URLSearchParams(fields), headers: { 'X-Twilio-Signature': signature } }));
	assert.equal(signed.status, 200);
	assert.match(await signed.text(), /Task not added/);
	const unsigned = await respond(new Request(url, { method: 'POST', body: new URLSearchParams(fields) }));
	assert.equal(unsigned.status, 403);

	for (const path of ['/tasks', '/notes', '/api/auth/sign-in/social', '/api/webhooks/whatsapp/nested']) {
		for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
			for (const contentType of ['application/x-www-form-urlencoded', 'multipart/form-data; boundary=test', 'text/plain', 'application/x-sveltekit-formdata']) {
				for (const origin of [undefined, 'https://attacker.example']) {
					const headers: Record<string, string> = { 'Content-Type': contentType };
					if (origin) headers.Origin = origin;
					const response = await respond(new Request(`https://dstask.example${path}`, { method, headers, body: 'test' }));
					assert.equal(response.status, 403, `${path} ${method} ${contentType} ${origin}`);
					assert.match(await response.text(), /Cross-site/);
				}
			}
		}
	}
	const sameOrigin = await respond(new Request('https://dstask.example/tasks', {
		method: 'POST', body: new URLSearchParams({ summary: 'Test' }), headers: { Origin: 'https://dstask.example' }
	}));
	assert.equal(sameOrigin.status, 303, 'Same-origin forms still reach browser authentication');
});
