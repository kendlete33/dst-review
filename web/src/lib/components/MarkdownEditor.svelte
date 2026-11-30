<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { EditorState } from '@codemirror/state';
	import { EditorView, keymap } from '@codemirror/view';
	import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
	import { autocompletion, type CompletionContext } from '@codemirror/autocomplete';
	import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
	import { languages } from '@codemirror/language-data';

	let {
		value = $bindable(''),
		notes = [],
		placeholder = 'Start writing… Use # for headings, **bold**, `code`, or [[Note title]] to link.',
		onchange,
		onsave
	}: {
		value: string;
		notes?: Array<{ id: string; title: string }>;
		placeholder?: string;
		onchange?: (text: string) => void;
		onsave?: () => void;
	} = $props();

	let container = $state<HTMLDivElement>();
	let editorView: EditorView | null = null;
	let internalChange = false;

	function wrapSelection(view: EditorView, prefix: string, suffix: string) {
		const { from, to } = view.state.selection.main;
		const selectedText = view.state.sliceDoc(from, to);
		if (!selectedText) {
			const insert = `${prefix}${suffix}`;
			view.dispatch({
				changes: { from, to, insert },
				selection: { anchor: from + prefix.length }
			});
		} else {
			view.dispatch({
				changes: { from, to, insert: `${prefix}${selectedText}${suffix}` },
				selection: { anchor: from + prefix.length, head: to + prefix.length }
			});
		}
		return true;
	}

	function insertLink(view: EditorView) {
		const { from, to } = view.state.selection.main;
		const selectedText = view.state.sliceDoc(from, to) || 'link';
		view.dispatch({
			changes: { from, to, insert: `[${selectedText}](url)` },
			selection: { anchor: from + selectedText.length + 3, head: from + selectedText.length + 6 }
		});
		return true;
	}

	function wikilinkCompletionSource(context: CompletionContext) {
		const word = context.matchBefore(/\[\[([^\]]*)$/);
		if (!word) return null;
		const query = word.text.slice(2).trim().toLowerCase();
		const matches = notes.filter((n) => !query || n.title.toLowerCase().includes(query));
		return {
			from: word.from + 2,
			options: matches.map((n) => ({
				label: n.title,
				apply: `${n.title}]]`,
				detail: 'Note',
				type: 'text'
			}))
		};
	}

	const dstaskTheme = EditorView.theme({
		'&': {
			height: '100%',
			fontSize: '14px',
			fontFamily: 'var(--font-editor)',
			color: 'var(--color-text)',
			backgroundColor: 'transparent'
		},
		'.cm-scroller': {
			fontFamily: 'var(--font-editor)',
			lineHeight: '1.75'
		},
		'.cm-content': {
			fontFamily: 'var(--font-editor)',
			padding: '0 2px var(--space-8)',
			caretColor: 'var(--color-accent)'
		},
		'.cm-line': {
			padding: '0 2px'
		},
		'&.cm-focused': {
			outline: 'none'
		},
		'.cm-cursor, .cm-dropCursor': {
			borderLeftColor: 'var(--color-accent)',
			borderLeftWidth: '2px'
		},
		'&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
			backgroundColor: 'var(--color-selected)'
		},
		'.cm-activeLine': {
			backgroundColor: 'transparent'
		},
		'.cm-gutters': {
			display: 'none'
		},
		'.cm-tooltip-autocomplete': {
			border: '1px solid var(--color-border)',
			borderRadius: 'var(--radius-md)',
			backgroundColor: 'var(--color-surface)',
			boxShadow: '0 8px 24px rgba(36, 51, 47, 0.12)',
			padding: '4px',
			maxHeight: '260px'
		},
		'.cm-tooltip-autocomplete > ul > li': {
			padding: '6px 10px',
			borderRadius: 'var(--radius-sm)',
			color: 'var(--color-text)',
			fontFamily: 'var(--font-ui)',
			fontSize: 'var(--text-sm)'
		},
		'.cm-tooltip-autocomplete > ul > li[aria-selected]': {
			backgroundColor: 'var(--color-selected)',
			color: 'var(--color-accent-hover)',
			fontWeight: '600'
		}
	});

	function initEditor() {
		if (!container) return;

		const customShortcuts = keymap.of([
			{ key: 'Mod-b', run: (view) => wrapSelection(view, '**', '**') },
			{ key: 'Mod-i', run: (view) => wrapSelection(view, '*', '*') },
			{ key: 'Mod-k', run: (view) => insertLink(view) },
			{
				key: 'Mod-s',
				run: () => {
					onsave?.();
					return true;
				}
			}
		]);

		const state = EditorState.create({
			doc: value || '',
			extensions: [
				history(),
				keymap.of([...defaultKeymap, ...historyKeymap]),
				customShortcuts,
				EditorView.lineWrapping,
				markdown({
					base: markdownLanguage,
					codeLanguages: languages
				}),
				autocompletion({
					override: [wikilinkCompletionSource]
				}),
				dstaskTheme,
				EditorView.updateListener.of((update) => {
					if (update.docChanged) {
						internalChange = true;
						const newText = update.state.doc.toString();
						value = newText;
						onchange?.(newText);
						internalChange = false;
					}
				})
			]
		});

		editorView = new EditorView({
			state,
			parent: container
		});
	}

	onMount(() => {
		initEditor();
	});

	onDestroy(() => {
		editorView?.destroy();
		editorView = null;
	});

	$effect(() => {
		if (editorView && !internalChange) {
			const currentDoc = editorView.state.doc.toString();
			if (currentDoc !== value) {
				editorView.dispatch({
					changes: { from: 0, to: currentDoc.length, insert: value || '' }
				});
			}
		}
	});
</script>

<div class="markdown-cm-wrapper" bind:this={container}></div>

<style>
	.markdown-cm-wrapper {
		width: 100%;
		height: 100%;
		min-height: 420px;
		display: flex;
		flex-direction: column;
	}

	.markdown-cm-wrapper :global(.cm-editor) {
		height: 100%;
		width: 100%;
	}
</style>
