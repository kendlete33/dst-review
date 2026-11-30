import { env } from '$env/dynamic/private';
import { getDb } from '$lib/server/db';
import { handleWhatsAppRequest } from '$lib/server/whatsapp';
import { createWhatsAppStore } from '$lib/server/whatsapp-store';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ request }) => handleWhatsAppRequest(request, {
	authToken: env.TWILIO_AUTH_TOKEN,
	accountSid: env.TWILIO_ACCOUNT_SID,
	webhookUrl: env.WHATSAPP_WEBHOOK_URL,
	allowedFrom: env.WHATSAPP_ALLOWED_FROM,
	to: env.WHATSAPP_TO,
	timeZone: env.WHATSAPP_TIME_ZONE || 'Europe/London',
	databaseConfigured: Boolean(env.DATABASE_URL)
}, createWhatsAppStore((query) => getDb().execute(query)));
