import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DURATION, MAX_DURATION, formatClock, formatDuration, parseDuration, remainingDuration, restoreTimer } from '../src/lib/pomodoro.ts';

test('formatClock drops the hour segment below an hour', () => {
	assert.equal(formatClock(DEFAULT_DURATION), '25:00');
	assert.equal(formatClock(0), '00:00');
	assert.equal(formatClock(59_000), '00:59');
	assert.equal(formatClock(59 * 60_000 + 59_000), '59:59');
});

test('formatClock keeps hours once a session runs past one', () => {
	assert.equal(formatClock(90 * 60_000), '1:30:00');
	assert.equal(formatClock(MAX_DURATION), '100:40:39');
});

test('formatClock rounds up like the underlying duration format', () => {
	assert.equal(formatClock(1), formatDuration(1).slice(3));
});

test('a restored running timer keeps counting from its end time', () => {
	const now = 1_000_000;
	const state = restoreTimer({ durationMs: DEFAULT_DURATION, remainingMs: 0, running: true, endAt: now + 60_000, completed: false }, now);
	assert.equal(state.running, true);
	assert.equal(remainingDuration(state, now), 60_000);
	assert.equal(formatClock(remainingDuration(state, now)), '01:00');
});

test('parseDuration still rejects input the custom field should refuse', () => {
	assert.equal(parseDuration('25:00'), DEFAULT_DURATION);
	assert.equal(parseDuration('0:00'), null);
	assert.equal(parseDuration('abc'), null);
});
