<script lang="ts">
	import { createEditor, union, type NodeJSON, definePlugin } from 'prosekit/core';
	import { Plugin } from 'prosekit/pm/state';
	import { Decoration, DecorationSet, type Decoration as PMDecoration } from 'prosekit/pm/view';
	import { defineBasicExtension } from 'prosekit/basic';
	import { definePlaceholder } from 'prosekit/extensions/placeholder';
	import { defineCodeBlockShiki } from 'prosekit/extensions/code-block';
	import { createJavaScriptRegexEngine } from '@shikijs/engine-javascript';
	import { TextSelection } from 'prosekit/pm/state';
	import { ProseKit } from 'prosekit/svelte';
	import NoteDocumentChange from './NoteDocumentChange.svelte';
	import CodeBlockControls from './CodeBlockControls.svelte';
	import NoteSlashMenu from './NoteSlashMenu.svelte';
	import NoteWikilinkAutocomplete from './NoteWikilinkAutocomplete.svelte';
	import 'prosekit/basic/style.css';
	import 'prosekit/basic/typography.css';

	let {
		document,
		notes = [],
		currentNoteId = null,
		onchange,
		onSave,
		onWikilinkOpen,
		onWikilinkCreate
	}: {
		document: Record<string, unknown>;
		notes?: Array<{ id: string; title: string }>;
		currentNoteId?: string | null;
		onchange: (next: Record<string, unknown>) => void;
		onSave?: () => void;
		onWikilinkOpen?: (id: string) => void;
		onWikilinkCreate?: (title: string) => void;
	} = $props();

	const wikilinkPattern = /\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/g;
	function findWikilink(text: string, offset: number) {
		wikilinkPattern.lastIndex = 0;
		for (const match of text.matchAll(wikilinkPattern)) {
			const start = match.index ?? 0;
			if (offset < start || offset > start + match[0].length) continue;
			return { match, title: match[1].trim() };
		}
		return null;
	}

	const extension = union(
		defineBasicExtension(),
		definePlaceholder({ placeholder: 'Write something, or type / for a block…' }),
		definePlugin(() => new Plugin({
			props: {
				decorations(state) {
					const decorations: PMDecoration[] = [];
					state.doc.descendants((node, pos) => {
						if (!node.isTextblock || node.type.name === 'codeBlock') return;
						wikilinkPattern.lastIndex = 0;
						for (const match of node.textContent.matchAll(wikilinkPattern)) {
							const title = match[1].trim();
							const resolved = notes.some((note) => note.title.toLocaleLowerCase() === title.toLocaleLowerCase());
							const start = pos + 1 + (match.index ?? 0);
							decorations.push(Decoration.inline(start, start + match[0].length, {
								class: resolved ? 'wikilink' : 'wikilink wikilink-unresolved',
								'data-wikilink-title': title
							}));
						}
					});
					return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
				},
				handleClick(view, position, event) {
					const targetElement = event.target;
					if (!(targetElement instanceof Element) || !targetElement.closest('.wikilink')) return false;
					const resolvedPosition = view.state.doc.resolve(position);
					if (!resolvedPosition.parent.isTextblock || resolvedPosition.parent.type.name === 'codeBlock') return false;
					const link = findWikilink(resolvedPosition.parent.textContent, resolvedPosition.parentOffset);
					if (!link) return false;
					const target = notes.find((note) => note.title.toLocaleLowerCase() === link.title.toLocaleLowerCase());
					if (target) {
						event.preventDefault();
						onWikilinkOpen?.(target.id);
						return true;
					}
					if (event.metaKey || event.ctrlKey) {
						event.preventDefault();
						onWikilinkCreate?.(link.title);
						return true;
					}
					return false;
				},
				handleKeyDown(view, event) {
					const resolvedPosition = view.state.selection.$from;
					if (resolvedPosition.parent.type.name !== 'codeBlock' || resolvedPosition.parentOffset !== 0) return false;
					if (event.key === 'Enter') {
						return insertParagraphAt(view, resolvedPosition.before());
					}
					if (event.key === 'ArrowUp') {
						const blockStart = resolvedPosition.before();
						const previous = resolvedPosition.nodeBefore;
						if (previous?.type.name === 'paragraph') {
							const previousStart = blockStart - previous.nodeSize + 1;
							const selection = TextSelection.create(view.state.doc, previousStart);
							view.dispatch(view.state.tr.setSelection(selection));
							return true;
						}
						if (resolvedPosition.depth === 1 && view.state.doc.firstChild === resolvedPosition.parent) {
							return insertParagraphAt(view, blockStart);
						}
					}
					return false;
				}
			}
		})),
		definePlugin(() => {
			return new Plugin({
				props: {
					decorations(state) {
						const decorations: PMDecoration[] = [];
						const active = state.selection.$from.parent.type.name === 'codeBlock' ? {
							blockStart: state.selection.$from.before(),
							contentStart: state.selection.$from.start(),
							text: state.selection.$from.parent.textContent,
							offset: state.selection.$from.parentOffset
						} : null;
						state.doc.descendants((node, pos) => {
							if (node.type.name !== 'codeBlock') return;
							decorations.push(Decoration.node(pos, pos + node.nodeSize, { spellcheck: 'false' }));
							const contentStart = pos + 1;
							const text = node.textContent;
							let lineStart = 0;
							let lineNumber = 1;
							while (lineStart <= text.length) {
								const lineEndCandidate = text.indexOf('\n', lineStart);
								const lineEnd = lineEndCandidate < 0 ? text.length : lineEndCandidate;
								const currentLineNumber = lineNumber;
								decorations.push(Decoration.widget(contentStart + lineStart, () => {
									const number = globalThis.document.createElement('span');
									number.className = 'code-line-number';
									number.textContent = String(currentLineNumber);
									number.style.top = `${(currentLineNumber - 1) * 1.5}em`;
									number.contentEditable = 'false';
									number.setAttribute('aria-hidden', 'true');
									return number;
								}, { side: -1, key: `code-line-${pos}-${currentLineNumber}` }));
								if (lineEndCandidate < 0) break;
								lineStart = lineEndCandidate + 1;
								lineNumber++;
							}
							return false;
						});
						if (!active) return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
						const { text, offset, contentStart } = active;
						const lineStart = text.lastIndexOf('\n', Math.max(0, offset - 1)) + 1;
						const lineEndCandidate = text.indexOf('\n', offset);
						const lineEnd = lineEndCandidate < 0 ? text.length : lineEndCandidate;
						if (lineEnd > lineStart) {
							decorations.push(Decoration.inline(contentStart + lineStart, contentStart + lineEnd, { class: 'code-current-line' }));
						}
						const left = text[offset - 1];
						const right = text[offset];
						const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
						const closings = Object.fromEntries(Object.entries(pairs).map(([opening, closing]) => [closing, opening]));
						const isOpen = (char: string | undefined): char is string => Boolean(char && pairs[char]);
						const isClose = (char: string | undefined): char is string => Boolean(char && closings[char]);
						let candidate = -1;
						if (isOpen(left)) candidate = offset - 1;
						else if (isClose(left)) candidate = offset - 1;
						else if (isOpen(right)) candidate = offset;
						else if (isClose(right)) candidate = offset;
						let open = -1;
						let close = -1;
						if (candidate >= 0) {
							const char = text[candidate];
							if (isOpen(char)) {
								const stack: string[] = [];
								for (let i = candidate; i < text.length; i++) {
									if (isOpen(text[i])) stack.push(text[i]);
									else if (isClose(text[i])) {
										if (stack.at(-1) !== closings[text[i]]) break;
										stack.pop();
										if (stack.length === 0) { open = candidate; close = i; break; }
									}
								}
							} else if (isClose(char)) {
								const stack: string[] = [];
								for (let i = candidate; i >= 0; i--) {
									if (isClose(text[i])) stack.push(text[i]);
									else if (isOpen(text[i])) {
										if (stack.at(-1) !== pairs[text[i]]) break;
										stack.pop();
										if (stack.length === 0) { open = i; close = candidate; break; }
									}
								}
							}
						}
						if (open >= 0 && close >= 0) {
							decorations.push(Decoration.inline(contentStart + open, contentStart + open + 1, { class: 'code-bracket-match' }));
							decorations.push(Decoration.inline(contentStart + close, contentStart + close + 1, { class: 'code-bracket-match' }));
						}
						return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
					}
				}
			});
		}),
		defineCodeBlockShiki({
			themes: ['github-light'],
			langs: ['text', 'javascript', 'typescript', 'json', 'html', 'css', 'bash', 'markdown', 'python', 'sql', 'go'],
			engine: createJavaScriptRegexEngine()
		})
	);
	function initialDocument() { return document as unknown as NodeJSON; }
	const editor = createEditor({ extension, defaultContent: initialDocument() });
	let leadingCodeBlock = $state(editor.state.doc.firstChild?.type.name === 'codeBlock');

	function insertParagraphAt(view: import('prosekit/pm/view').EditorView, position: number) {
		const paragraph = view.state.schema.nodes.paragraph.createAndFill();
		if (!paragraph) return false;
		const transaction = view.state.tr.insert(position, paragraph);
		transaction.setSelection(TextSelection.create(transaction.doc, position + 1));
		view.dispatch(transaction);
		return true;
	}

	function mountEditor(node: HTMLElement) {
		editor.mount(node);
		return { destroy: () => editor.unmount() };
	}

	function insertParagraphBeforeLeadingCodeBlock() {
		const state = editor.state;
		if (state.doc.firstChild?.type.name !== 'codeBlock') return;
		insertParagraphAt(editor.view, 0);
		editor.focus();
	}

	function handleKeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
			event.preventDefault();
			onSave?.();
		}
	}

	function handleDocumentChange(next: Record<string, unknown>) {
		leadingCodeBlock = editor.state.doc.firstChild?.type.name === 'codeBlock';
		onchange(next);
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<ProseKit {editor}>
	<div class="document-editor-frame">
		{#if leadingCodeBlock}<button type="button" class="insert-before-code" aria-label="Insert paragraph before code block" onclick={insertParagraphBeforeLeadingCodeBlock}></button>{/if}
		<div class="document-editor" use:mountEditor></div>
		<CodeBlockControls />
		<NoteDocumentChange onchange={handleDocumentChange} />
		<NoteSlashMenu />
		<NoteWikilinkAutocomplete {notes} {currentNoteId} />
	</div>
</ProseKit>

<style>
	.document-editor-frame {
		position: relative;
		min-height: 420px;
	}

	.document-editor {
		min-height: 420px;
		outline: none;
		font-family: var(--font-ui);
		font-size: 1rem;
		line-height: 1.8;
		color: var(--color-text);
		caret-color: var(--color-accent);
	}

	.document-editor :global(.ProseMirror) {
		min-height: 420px;
		outline: none;
	}
	/*
	 * prosekit/basic/typography.css sets marker `top: 4px` for padded paragraphs
	 * (`.ProseMirror …:has(> div.list-content > p)`). That rule loads after notes.css
	 * and beats it on specificity, which is why the checkbox sat above the text.
	 */
	.document-editor :global(.prosemirror-flat-list) {
		line-height: 1.5;
	}
	.document-editor :global(.prosemirror-flat-list > div.list-content > p) {
		margin: 0;
		padding: 0;
		line-height: inherit;
	}
	.document-editor :global(.prosemirror-flat-list:has(> div.list-content > p))::before,
	.document-editor :global(.prosemirror-flat-list:has(> div.list-content > p) > .list-marker) {
		top: 0;
		width: 1.5em;
		height: 1.5em;
	}
	.document-editor :global(.prosemirror-flat-list[data-list-kind="task"] > .list-marker),
	.document-editor :global(.prosemirror-flat-list[data-list-kind="task"] > .list-marker *) {
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.document-editor :global(.prosemirror-flat-list[data-list-kind="task"] > .list-marker input) {
		width: 1em;
		height: 1em;
		margin: 0;
	}
	.document-editor :global(.ProseMirror-gapcursor) { position: absolute; display: none !important; pointer-events: none; }
	.document-editor :global(.ProseMirror-gapcursor::after) { content: ''; display: block; width: 20px; border-top: 1px solid #35413c; }
	.insert-before-code {
		position: absolute;
		z-index: 1;
		top: 0;
		left: 50%;
		width: min(72ch, 100%);
		height: 1.2em;
		transform: translateX(-50%);
		border: 0;
		padding: 0;
		background: transparent;
		cursor: text;
	}
</style>
