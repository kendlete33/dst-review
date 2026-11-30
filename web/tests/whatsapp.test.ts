import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { handleWhatsAppRequest, type WhatsAppConfig, type WhatsAppCapture } from '../src/lib/server/whatsapp.ts';

const config: WhatsAppConfig = {
	authToken: 'test-token', accountSid: `AC${'1'.repeat(32)}`,
	webhookUrl: 'https://dstask.example/api/webhooks/whatsapp',
	allowedFrom: 'whatsapp:+447700900001', to: 'whatsapp:+14155238886',
	timeZone: 'Europe/London', databaseConfigured: true
};

function signedRequest(overrides: Record<string, string> = {}, url = config.webhookUrl!) {
	const fields = {
		AccountSid: config.accountSid!, From: config.allowedFrom!, To: config.to!,
		MessageSid: `SM${'2'.repeat(32)}`, NumMedia: '0', Body: 'Call plumber', ...overrides
	};
	const payload = url + Object.entries(fields).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
		.map(([key, value]) => key + value).join('');
	return new Request(url, {
		method: 'POST', body: new URLSearchParams(fields),
		headers: { 'X-Twilio-Signature': createHmac('sha1', config.authToken!).update(payload).digest('base64') }
	});
}

test('a signed message creates a task with existing syntax, local dates and escaped confirmation', async () => {
	let captured: WhatsAppCapture | undefined;
	const response = await handleWhatsAppRequest(signedRequest({
		Body: 'Call <plumber> & book @home #Repairs P1 due:tomorrow', FutureTwilioField: ' included '
	}), config, async (capture) => { captured = capture; return capture.reply; }, new Date('2026-07-01T23:30:00Z'));
	assert.equal(response.status, 200);
	assert.match(response.headers.get('content-type')!, /xml/);
	assert.deepEqual(captured?.task, {
		summary: 'Call <plumber> & book', project: 'home', tags: ['repairs'], priority: 'P1',
		dueAt: new Date('2026-07-03T00:00:00Z')
	});
	const xml = await response.text();
	assert.match(xml, /Call &lt;plumber&gt; &amp; book/);
	assert.match(xml, /2026-07-03/);
});

test('forged signatures, changed parameters, wrong accounts and unapproved numbers never reach storage', async () => {
	const invalidSignature = signedRequest();
	invalidSignature.headers.set('X-Twilio-Signature', 'forged');
	const tampered = signedRequest();
	const tamperedBody = new URLSearchParams(await tampered.text());
	tamperedBody.set('Body', 'Changed task');
	const requests = [invalidSignature,
		new Request(config.webhookUrl!, { method: 'POST', headers: tampered.headers, body: tamperedBody }),
		signedRequest({ AccountSid: `AC${'3'.repeat(32)}` }), signedRequest({ From: 'whatsapp:+447700900002' }),
		signedRequest({ To: 'whatsapp:+447700900003' }), signedRequest({ From: '+447700900001' }),
		signedRequest({}, `${config.webhookUrl}?unexpected=1`)
	];
	for (const request of requests) {
		const response = await handleWhatsAppRequest(request, config, async () => { assert.fail('unauthorized write'); });
		assert.equal(response.status, 403);
	}
});

test('missing or invalid server configuration fails closed', async () => {
	for (const change of [
		{ authToken: '' }, { accountSid: '' }, { allowedFrom: '' }, { to: '' }, { webhookUrl: '' },
		{ webhookUrl: 'http://dstask.example/api/webhooks/whatsapp' },
		{ timeZone: 'invalid/zone' }, { databaseConfigured: false }
	]) {
		const response = await handleWhatsAppRequest(signedRequest(), { ...config, ...change }, async () => {
			assert.fail('unconfigured write');
		});
		assert.equal(response.status, 503);
	}
});

test('every sender in a comma-separated allowlist can create shared tasks', async () => {
	const senders = [
		'whatsapp:+447700900001', 'whatsapp:+447700900002', 'whatsapp:+447700900003',
		'whatsapp:+447700900004', 'whatsapp:+447700900005'
	];
	const multiConfig = { ...config, allowedFrom: ` ${senders.join(', ')} ` };
	const summaries: string[] = [];
	for (const [index, sender] of senders.entries()) {
		const response = await handleWhatsAppRequest(signedRequest({ From: sender, Body: `Task ${index + 1}` }), multiConfig,
			async ({ task, reply }) => { summaries.push(task.summary); return reply; });
		assert.equal(response.status, 200);
		assert.match(await response.text(), /Added:/);
	}
	assert.deepEqual(summaries, ['Task 1', 'Task 2', 'Task 3', 'Task 4', 'Task 5']);
});

test('a multi-number allowlist still requires an exact sender match and valid signature', async () => {
	const multiConfig = { ...config, allowedFrom: 'whatsapp:+447700900001,whatsapp:+447700900002' };
	const forged = signedRequest({ From: 'whatsapp:+447700900002' });
	forged.headers.set('X-Twilio-Signature', 'forged');
	for (const request of [
		signedRequest({ From: 'whatsapp:+447700900003' }),
		signedRequest({ From: 'whatsapp:+44770090000' }),
		signedRequest({ From: '+447700900002' }), forged
	]) {
		const response = await handleWhatsAppRequest(request, multiConfig, async () => { assert.fail('unauthorized write'); });
		assert.equal(response.status, 403);
	}
});

test('an empty or malformed allowlist entry disables capture instead of being ignored', async () => {
	for (const allowedFrom of [
		' ', ',', 'whatsapp:+447700900001,', ',whatsapp:+447700900001',
		'whatsapp:+447700900001,,whatsapp:+447700900002',
		'whatsapp:+447700900001,+447700900002', 'whatsapp:+447700900001,*',
		'whatsapp:+447700900001,whatsapp:+44 7700900002'
	]) {
		const response = await handleWhatsAppRequest(signedRequest(), { ...config, allowedFrom }, async () => {
			assert.fail('invalid configuration allowed a write');
		});
		assert.equal(response.status, 503);
	}
});

test('invalid task input and media receive guidance without creating tasks', async () => {
	const inputs: Record<string, string>[] = [
		{ Body: 'Call plumber due:2026-02-30' }, { Body: '' }, { Body: 'x'.repeat(501) },
		{ Body: 'Photo caption', NumMedia: '1' }, { Body: '@home P1 #tag' }
	];
	for (const fields of inputs) {
		const response = await handleWhatsAppRequest(signedRequest(fields), config, async () => { assert.fail('invalid task written'); });
		assert.equal(response.status, 200);
		assert.match(await response.text(), /<Message>/);
	}
});

test('relative dates respect the London daylight saving boundary', async () => {
	for (const [instant, dueDate] of [
		['2026-10-24T23:30:00Z', '2026-10-25'], ['2026-10-25T23:30:00Z', '2026-10-25']
	]) {
		await handleWhatsAppRequest(signedRequest({ Body: 'Test due:today' }), config, async ({ task, reply }) => {
			assert.equal(task.dueAt?.toISOString().slice(0, 10), dueDate);
			return reply;
		}, new Date(instant));
	}
});

test('a replay returns the stored confirmation and database failures are not acknowledged as success', async () => {
	const replay = await handleWhatsAppRequest(signedRequest(), config, async () => 'Added: original task');
	assert.match(await replay.text(), /Added: original task/);
	const failure = await handleWhatsAppRequest(signedRequest(), config, async () => { throw new Error('private database error'); });
	assert.equal(failure.status, 503);
	assert.doesNotMatch(await failure.text(), /Added|private database error/);
});

test('only well-formed form POSTs and message identifiers are accepted', async () => {
	for (const [request, status] of [
		[new Request(config.webhookUrl!), 405],
		[new Request(config.webhookUrl!, { method: 'POST', body: '{}' }), 415],
		[signedRequest({ MessageSid: 'not-a-message' }), 400],
		[signedRequest({ NumMedia: 'invalid' }), 400]
	] as const) {
		assert.equal((await handleWhatsAppRequest(request, config, async () => { assert.fail('invalid request written'); })).status, status);
	}
});
