import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldReturnCaptureFocus } from '../src/lib/capture-focus.ts';

test('the capture field takes focus back from the page and the submit button only', () => {
 const field = {};
 const body = {};
 const button = {};
 const search = {};
 const takenFrom = [body, button];
 assert.equal(shouldReturnCaptureFocus(field, field, takenFrom), false);
 assert.equal(shouldReturnCaptureFocus(body, field, takenFrom), true);
 assert.equal(shouldReturnCaptureFocus(button, field, takenFrom), true);
 assert.equal(shouldReturnCaptureFocus(null, field, takenFrom), true);
 assert.equal(shouldReturnCaptureFocus(search, field, takenFrom), false);
});
