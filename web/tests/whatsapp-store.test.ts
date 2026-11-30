import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import pg from 'pg';
import { PgDialect } from 'drizzle-orm/pg-core';
import { createWhatsAppStore } from '../src/lib/server/whatsapp-store.ts';
import type { WhatsAppCapture } from '../src/lib/server/whatsapp.ts';

// Opt-in: creates and drops its own database on the supplied local test cluster.
test('WhatsApp persistence against PostgreSQL', { skip: !process.env.WHATSAPP_TEST_DATABASE_URL }, async (t) => {
	const admin = new pg.Pool({ connectionString: process.env.WHATSAPP_TEST_DATABASE_URL });
	const database = `whatsapp_test_${randomUUID().replaceAll('-', '')}`;
	await admin.query(`CREATE DATABASE ${database}`);
	const url = new URL(process.env.WHATSAPP_TEST_DATABASE_URL!);
	url.pathname = `/${database}`;
	const pool = new pg.Pool({ connectionString: url.href });
	t.after(async () => {
		await pool.end();
		await admin.query(`DROP DATABASE ${database}`);
		await admin.end();
	});
	const journal = JSON.parse(await readFile(new URL('../drizzle/meta/_journal.json', import.meta.url), 'utf8'));
	for (const { tag } of journal.entries) {
		await pool.query(await readFile(new URL(`../drizzle/${tag}.sql`, import.meta.url), 'utf8'));
	}
	const dialect = new PgDialect();
	const save = createWhatsAppStore(async (query) => {
		const { sql, params } = dialect.sqlToQuery(query);
		return pool.query(sql, params);
	});
	const capture: WhatsAppCapture = {
		messageSid: `SM${'1'.repeat(32)}`, reply: 'Added: Book plumber',
		task: { summary: 'Book plumber', project: 'home', priority: 'P1', tags: ['home', 'repairs'], dueAt: new Date('2026-10-27T00:00:00Z') }
	};

	await t.test('simultaneous deliveries create one complete task and preserve the first confirmation', async () => {
		assert.deepEqual(await Promise.all(Array.from({ length: 8 }, () => save(capture))), Array(8).fill('Added: Book plumber'));
		const { rows } = await pool.query('SELECT * FROM tasks');
		assert.equal(rows.length, 1);
		assert.equal(rows[0].summary, 'Book plumber');
		assert.equal(rows[0].project, 'home');
		assert.equal(rows[0].priority, 'P1');
		assert.equal(rows[0].user_id, null);
		assert.equal(rows[0].completed, false);
		assert.equal(rows[0].due_at.toISOString(), '2026-10-27T00:00:00.000Z');
		assert.deepEqual((await pool.query('SELECT tag FROM task_tags ORDER BY tag')).rows, [{ tag: 'home' }, { tag: 'repairs' }]);
		assert.equal(await save({ ...capture, reply: 'Changed reply', task: { ...capture.task, summary: 'Changed' } }), 'Added: Book plumber');
		assert.equal((await pool.query('SELECT summary FROM tasks')).rows[0].summary, 'Book plumber');
	});

	await t.test('deleting a task does not let a redelivery recreate it', async () => {
		await pool.query('DELETE FROM tasks');
		assert.equal(await save(capture), 'Added: Book plumber');
		assert.equal((await pool.query('SELECT * FROM tasks')).rows.length, 0);
		assert.equal((await pool.query('SELECT * FROM whatsapp_messages')).rows.length, 1);
	});

	await t.test('a failed tag insert rolls back the task and receipt so retry can succeed', async () => {
		const next = { ...capture, messageSid: `SM${'2'.repeat(32)}` };
		await assert.rejects(save({ ...next, task: { ...next.task, tags: ['duplicate', 'duplicate'] } }));
		assert.equal((await pool.query('SELECT * FROM tasks')).rows.length, 0);
		assert.equal((await pool.query('SELECT * FROM whatsapp_messages WHERE message_sid = $1', [next.messageSid])).rows.length, 0);
		assert.equal(await save(next), 'Added: Book plumber');
		assert.equal((await pool.query('SELECT * FROM tasks')).rows.length, 1);
	});

	await t.test('a separate message with the same text creates a new inbox task without tags', async () => {
		await save({ ...capture, messageSid: `SM${'3'.repeat(32)}`, task: { ...capture.task, project: null, tags: [], dueAt: null } });
		const { rows } = await pool.query('SELECT * FROM tasks WHERE project IS NULL');
		assert.equal(rows.length, 1);
		assert.equal(rows[0].due_at, null);
		assert.equal((await pool.query('SELECT * FROM task_tags WHERE task_id = $1', [rows[0].id])).rows.length, 0);
	});
});
