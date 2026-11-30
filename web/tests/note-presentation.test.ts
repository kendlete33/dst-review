import { test } from 'node:test';
import assert from 'node:assert/strict';
import { highlightMarkdown, chooseNoteId } from '../src/lib/note-presentation.ts';
import { renderMarkdown } from '../src/lib/render-markdown.ts';

test('the writing layer colours Markdown markers without rendering or trusting embedded HTML', () => {
	const html = highlightMarkdown('# Plan\n- **Ship** `today`\n<script>alert("x")</script>');
	assert.match(html, /class="md-marker">#<\/span> <span class="md-heading">Plan<\/span>/);
	assert.match(html, /class="md-marker">-<\/span> <span class="md-strong">\*\*Ship\*\*<\/span>/);
	assert.match(html, /class="md-code">`today`<\/span>/);
	assert.match(html, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;/);
	assert.doesNotMatch(html, /<script>/);
});

test('fenced code stays literal until its closing fence', () => {
	const html = highlightMarkdown('```js\n# not a heading\n```\n# Heading');
	assert.match(html, /class="md-code-line"># not a heading<\/span>/);
	assert.match(html, /class="md-marker">#<\/span> <span class="md-heading">Heading<\/span>/);
});

test('notes open the newest note in the selected directory unless a note is requested', () => {
	const notes = [
		{ id: 'recent', folderPath: 'Work' },
		{ id: 'child', folderPath: 'Work/Planning' },
		{ id: 'older', folderPath: 'Personal' }
	];
	assert.equal(chooseNoteId(notes, '', 'Work'), 'recent');
	assert.equal(chooseNoteId(notes, '', 'Work/Planning'), 'child');
	assert.equal(chooseNoteId(notes, 'older', 'Work'), 'older');
	assert.equal(chooseNoteId([], '', ''), null);
});

test('renderMarkdown resolves [[wikilinks]] for existing notes and marks unresolved ones', () => {
	const notes = [
		{ id: '11111111-1111-1111-1111-111111111111', title: 'Architecture' },
		{ id: '22222222-2222-2222-2222-222222222222', title: 'Design System' }
	];
	const output = renderMarkdown('See [[Architecture]] and [[Design System|tokens]] or [[Future Note]].', notes);
	assert.match(output, /<a class="wikilink" href="\/notes\?note=11111111-1111-1111-1111-111111111111"[^>]*>Architecture<\/a>/);
	assert.match(output, /<a class="wikilink" href="\/notes\?note=22222222-2222-2222-2222-222222222222"[^>]*>tokens<\/a>/);
	assert.match(output, /<span class="wikilink wikilink-unresolved"[^>]*>Future Note<\/span>/);
});

test('renderMarkdown renders code blocks with language labels and copy buttons', () => {
	const output = renderMarkdown('```typescript\nconst message: string = "hello";\n```');
	assert.match(output, /class="code-fence-wrapper"/);
	assert.match(output, /class="code-fence-lang">typescript<\/span>/);
	assert.match(output, /class="code-copy-btn"/);
	assert.match(output, /class="hljs language-typescript"/);
	assert.match(output, /class="hljs-keyword">const<\/span>/);
});

test('renderMarkdown preserves literal text inside code fences without transforming wikilinks', () => {
	const notes = [{ id: '123', title: 'Roadmap' }];
	const output = renderMarkdown('```\n[[Roadmap]]\n```', notes);
	assert.match(output, /\[\[Roadmap\]\]/);
	assert.doesNotMatch(output, /class="wikilink"/);
});

test('a wikilink in a task description resolves only when the note list is supplied', () => {
 const notes = [{ id: '11111111-1111-4111-8111-111111111111', title: 'Cert rotation' }];
 const source = 'Follow [[Cert rotation]] before the window closes.';
 const linked = renderMarkdown(source, notes);
 assert.match(linked, /href="\/notes\?note=11111111-1111-4111-8111-111111111111"/);
 assert.match(linked, /class="wikilink"/);
 // The bug this guards: calling renderMarkdown without the note list left every link inert.
 const unlinked = renderMarkdown(source);
 assert.match(unlinked, /wikilink-unresolved/);
 assert.doesNotMatch(unlinked, /href=/);
});
