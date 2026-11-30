import assert from 'node:assert/strict';
import test from 'node:test';
import { guardFormOrigin } from '../src/lib/server/form-origin.ts';

test('form-origin guard exempts only POST to the exact signed webhook path', () => {
	for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
		for (const path of ['/tasks', '/api/auth/sign-in/social', '/api/webhooks/whatsapp', '/api/webhooks/whatsapp/extra']) {
			const url = new URL(path, 'https://dstask.example');
			for (const type of ['application/x-www-form-urlencoded', 'multipart/form-data; boundary=test', 'text/plain', 'application/x-sveltekit-formdata']) {
				const request = new Request(url, { method, headers: { 'Content-Type': type } });
				assert.equal(guardFormOrigin(request, url)?.status ?? null,
					method === 'POST' && path === '/api/webhooks/whatsapp' ? null : 403);
			}
		}
	}
});

test('same-origin forms and non-form API requests continue to authentication', async () => {
	const url = new URL('https://dstask.example/tasks');
	assert.equal(guardFormOrigin(new Request(url, {
		method: 'POST', headers: { Origin: url.origin, 'Content-Type': 'application/x-www-form-urlencoded' }
	}), url), null);
	assert.equal(guardFormOrigin(new Request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' } }), url), null);
	assert.equal(guardFormOrigin(new Request(url), url), null);
	const blocked = guardFormOrigin(new Request(url, {
		method: 'POST', headers: { Origin: 'https://attacker.example', 'Content-Type': 'text/plain', Accept: 'application/json' }
	}), url);
	assert.equal(blocked?.status, 403);
	assert.match((await blocked!.json()).message, /Cross-site/);
});
