import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTaskTitle } from '../src/lib/task-title.ts';

test('task titles turn Markdown links into links while keeping inline code', () => {
	assert.deepEqual(parseTaskTitle('Read [the guide](https://example.com/guide) then `deploy`'), [
		{ type: 'text', text: 'Read ' },
		{ type: 'link', text: 'the guide', href: 'https://example.com/guide' },
		{ type: 'text', text: ' then ' },
		{ type: 'code', text: 'deploy' }
	]);
});

test('task title links accept relative paths and leave unsafe links as text', () => {
	assert.deepEqual(parseTaskTitle('[notes](/notes?note=123) [bad](javascript:alert(1))'), [
		{ type: 'link', text: 'notes', href: '/notes?note=123' },
		{ type: 'text', text: ' [bad](javascript:alert(1))' }
	]);
});

test('link syntax inside inline code stays literal', () => {
	assert.deepEqual(parseTaskTitle('`[label](https://example.com)`'), [
		{ type: 'code', text: '[label](https://example.com)' }
	]);
});
