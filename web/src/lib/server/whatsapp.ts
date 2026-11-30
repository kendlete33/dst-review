import twilio from 'twilio';
import { parseQuickTask, type Priority } from '../task-input.ts';
import { parseCreateTask } from './tasks-api.ts';

export const WHATSAPP_WEBHOOK_PATH = '/api/webhooks/whatsapp';

export type WhatsAppConfig = {
	authToken?: string;
	accountSid?: string;
	webhookUrl?: string;
	allowedFrom?: string;
	to?: string;
	timeZone?: string;
	databaseConfigured: boolean;
};

export type WhatsAppCapture = {
	messageSid: string;
	task: { summary: string; project: string | null; priority: Priority; dueAt: Date | null; tags: string[] };
	reply: string;
};
export type SaveWhatsAppTask = (capture: WhatsAppCapture) => Promise<string>;

function reply(message: string) {
	const response = new twilio.twiml.MessagingResponse();
	// XML 1.0 cannot encode control characters or lone surrogates from pasted text.
	response.message(message.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, ''));
	return new Response(response.toString(), {
		headers: { 'Content-Type': 'text/xml; charset=utf-8', 'Cache-Control': 'no-store' }
	});
}

function error(message: string, status: number) {
	return new Response(message, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function handleWhatsAppRequest(
	request: Request, config: WhatsAppConfig, saveTask: SaveWhatsAppTask, now = new Date()
): Promise<Response> {
	if (request.method !== 'POST') return error('Use POST.', 405);
	const { authToken, accountSid, webhookUrl, allowedFrom, to } = config;
	const address = /^whatsapp:\+[1-9]\d{7,14}$/;
	const allowedSenders = (allowedFrom ?? '').split(',').map((sender) => sender.trim());
	let today: string;
	try {
		if (!config.databaseConfigured || !authToken || !/^AC[0-9a-f]{32}$/i.test(accountSid ?? '') ||
			!allowedSenders.every((sender) => address.test(sender)) || !address.test(to ?? '') || !webhookUrl) throw new Error();
		const publicUrl = new URL(webhookUrl);
		if (publicUrl.protocol !== 'https:' || publicUrl.pathname !== WHATSAPP_WEBHOOK_PATH ||
			publicUrl.search || publicUrl.hash || publicUrl.username || publicUrl.password) throw new Error();
		const parts = new Intl.DateTimeFormat('en-CA', {
			timeZone: config.timeZone ?? 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit'
		}).formatToParts(now);
		today = ['year', 'month', 'day'].map((type) => parts.find((part) => part.type === type)!.value).join('-');
	} catch {
		return error('WhatsApp is not configured.', 503);
	}
	const requestUrl = new URL(request.url);
	if (requestUrl.pathname !== WHATSAPP_WEBHOOK_PATH || requestUrl.search) return error('Forbidden.', 403);
	if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/x-www-form-urlencoded') {
		return error('Send a form-encoded body.', 415);
	}
	if (Number(request.headers.get('content-length')) > 32_768) return error('Request too large.', 413);
	const body = await request.text();
	if (Buffer.byteLength(body) > 32_768) return error('Request too large.', 413);
	const form = new URLSearchParams(body);
	const params: Record<string, string> = Object.create(null);
	for (const [key, value] of form) {
		// Twilio's incoming-message fields are singular. Never silently drop duplicates.
		if (Object.hasOwn(params, key)) return error('Duplicate form fields.', 400);
		params[key] = value;
	}
	const signature = request.headers.get('x-twilio-signature') ?? '';
	if (!twilio.validateRequest(authToken!, signature, webhookUrl!, params) ||
		params.AccountSid !== accountSid || !allowedSenders.includes(params.From) || params.To !== to) {
		return error('Forbidden.', 403);
	}
	if (!/^SM[0-9a-f]{32}$/i.test(params.MessageSid ?? '') || !/^\d+$/.test(params.NumMedia ?? '')) {
		return error('Invalid message metadata.', 400);
	}
	if (Number(params.NumMedia) > 0) return reply('Please send text only. Photos, files and voice notes are not supported yet.');
	const quickTask = parseQuickTask(params.Body ?? '', today);
	if (quickTask.error) return reply(`Task not added: ${quickTask.error}`);
	const parsed = parseCreateTask({
		summary: quickTask.summary, project: quickTask.project, priority: quickTask.priority,
		tags: quickTask.tags, dueDate: quickTask.dueDate || null
	});
	if (!parsed.success) return reply(`Task not added: ${parsed.error.issues[0]?.message ?? 'Check the task text.'}`);
	const { summary, project, priority, dueAt, tags } = parsed.data;
	const task = { summary, project, priority, dueAt, tags };
	const confirmation = [
		`Added: ${summary}`, `Project: ${project ?? 'Inbox'} · ${priority}`,
		dueAt ? `Due: ${dueAt.toISOString().slice(0, 10)}` : '',
		tags.length ? tags.map((tag) => `#${tag}`).join(' ') : ''
	].filter(Boolean).join('\n');
	try {
		return reply(await saveTask({ messageSid: params.MessageSid, task, reply: confirmation }));
	} catch {
		// Do not acknowledge a failed write or expose credentials/message text in logs.
		console.error('WhatsApp task persistence failed.');
		return error('Task could not be saved. Please retry later.', 503);
	}
}
