import { randomUUID } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import type { SaveWhatsAppTask } from './whatsapp.ts';

type Execute = (query: SQL) => Promise<{ rows: Record<string, unknown>[] }>;

export function createWhatsAppStore(execute: Execute): SaveWhatsAppTask {
	return async ({ messageSid, task, reply }) => {
		const id = randomUUID();
		// One PostgreSQL statement: either receipt, task and tags all commit, or none do.
		// The unique receipt arbitrates concurrent deliveries, including after task deletion.
		const result = await execute(sql`
			WITH receipt AS (
				INSERT INTO whatsapp_messages (message_sid, reply)
				VALUES (${messageSid}, ${reply})
				ON CONFLICT (message_sid) DO NOTHING
				RETURNING reply
			), created_task AS (
				INSERT INTO tasks (id, user_id, summary, project, priority, due_at)
				SELECT ${id}::uuid, NULL, ${task.summary}, ${task.project}, ${task.priority}, ${task.dueAt?.toISOString() ?? null}::timestamptz
				FROM receipt
				RETURNING id
			), created_tags AS (
				INSERT INTO task_tags (task_id, tag)
				SELECT created_task.id, tag.value
				FROM created_task CROSS JOIN jsonb_array_elements_text(${JSON.stringify(task.tags)}::jsonb) AS tag(value)
			)
			SELECT reply FROM receipt
		`);
		if (result.rows.length) return String(result.rows[0].reply);
		// Use a fresh statement/snapshot: a concurrent INSERT may have won after our
		// previous snapshot was taken, so selecting in the CTE could miss its receipt.
		const existing = await execute(sql`SELECT reply FROM whatsapp_messages WHERE message_sid = ${messageSid}`);
		if (!existing.rows.length) throw new Error('WhatsApp receipt missing after conflict.');
		return String(existing.rows[0].reply);
	};
}
