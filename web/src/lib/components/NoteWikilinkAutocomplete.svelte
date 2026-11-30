<script lang="ts">
	import { AutocompleteItem, AutocompletePopup, AutocompletePositioner, AutocompleteRoot } from 'prosekit/svelte/autocomplete';
	import type { BasicExtension } from 'prosekit/basic';
	import { useEditor } from 'prosekit/svelte';

	let { notes = [], currentNoteId = null }: { notes?: Array<{ id: string; title: string }>; currentNoteId?: string | null } = $props();
	const editor = useEditor<BasicExtension>();
	const regex = /\[\[([^\]\n|]*)$/u;
	let suggestedNotes = $derived(notes.filter((note) => note.id !== currentNoteId));

	function insertTarget(title: string) {
		$editor.view.dispatch($editor.state.tr.insertText(`[[${title}]]`));
	}
</script>

<AutocompleteRoot {regex}>
	<AutocompletePositioner class="wikilink-positioner">
		<AutocompletePopup class="wikilink-popup">
			{#each suggestedNotes as note (note.id)}
				<AutocompleteItem value={note.title} onSelect={() => insertTarget(note.title)}>
					<span>{note.title}</span>
					<small>Link to note</small>
				</AutocompleteItem>
			{/each}
		</AutocompletePopup>
	</AutocompletePositioner>
</AutocompleteRoot>

<style>
	:global(prosekit-autocomplete-positioner.wikilink-positioner) { z-index: 30; }
	:global(prosekit-autocomplete-popup.wikilink-popup) {
		display: flex;
		min-width: 230px;
		max-height: 280px;
		flex-direction: column;
		overflow-y: auto;
		padding: 2px;
		border: 1px solid #e5e8e6;
		border-radius: 8px;
		background: var(--color-surface);
		box-shadow: 0 3px 10px rgb(25 38 32 / 7%);
	}
	:global(prosekit-autocomplete-popup.wikilink-popup prosekit-autocomplete-item) {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		min-height: 36px;
		padding: 5px 9px;
		border-radius: var(--radius-sm);
		color: var(--color-text);
		font-size: var(--text-sm);
		cursor: default;
	}
	:global(prosekit-autocomplete-popup.wikilink-popup prosekit-autocomplete-item[data-highlighted]) { background: var(--color-selected); }
	:global(prosekit-autocomplete-popup.wikilink-popup small) { color: var(--color-muted); font-size: var(--text-xs); }
</style>
