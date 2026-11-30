<script lang="ts">
	import { AutocompleteItem, AutocompletePopup, AutocompletePositioner, AutocompleteRoot } from 'prosekit/svelte/autocomplete';
	import type { BasicExtension } from 'prosekit/basic';
	import { useEditor } from 'prosekit/svelte';

	const editor = useEditor<BasicExtension>();
	const regex = /(?:^|\s)\/(\S.*)?$/u;
	const commands = [
		{ label: 'Text', description: 'Plain paragraph', run: () => $editor.commands.setParagraph() },
		{ label: 'Heading 1', description: 'Large heading', run: () => $editor.commands.setHeading({ level: 1 }) },
		{ label: 'Heading 2', description: 'Section heading', run: () => $editor.commands.setHeading({ level: 2 }) },
		{ label: 'Heading 3', description: 'Small heading', run: () => $editor.commands.setHeading({ level: 3 }) },
		{ label: 'Bullet list', description: 'Unordered list', run: () => $editor.commands.wrapInList({ kind: 'bullet' }) },
		{ label: 'Numbered list', description: 'Ordered list', run: () => $editor.commands.wrapInList({ kind: 'ordered' }) },
		{ label: 'Checklist', description: 'Tick-boxes inside this note', run: () => $editor.commands.wrapInList({ kind: 'task' }) },
		{ label: 'Quote', description: 'Block quote', run: () => $editor.commands.setBlockquote() },
		{ label: 'Code block', description: 'Fenced code', run: () => $editor.commands.setCodeBlock() },
		{ label: 'Divider', description: 'Horizontal rule', run: () => $editor.commands.insertHorizontalRule() },
		{ label: 'Table', description: '3 × 3 table', run: () => $editor.commands.insertTable({ row: 3, col: 3 }) }
	];
</script>

<AutocompleteRoot {regex}>
	<AutocompletePositioner class="slash-positioner">
		<AutocompletePopup class="slash-popup">
			{#each commands as command (command.label)}
				<AutocompleteItem value={command.label} onSelect={command.run}>
					<span>{command.label}</span>
					<small>{command.description}</small>
				</AutocompleteItem>
			{/each}
		</AutocompletePopup>
	</AutocompletePositioner>
</AutocompleteRoot>

<style>
	:global(prosekit-autocomplete-root),
	:global(prosekit-autocomplete-positioner),
	:global(prosekit-autocomplete-popup) {
		border: 0;
		outline: 0 !important;
		box-shadow: none;
	}
	:global(prosekit-autocomplete-positioner[data-state='closed']),
	:global(prosekit-autocomplete-popup[data-state='closed']) { display: none !important; }
	:global(prosekit-autocomplete-positioner.slash-positioner) { z-index: 30; }
	:global(prosekit-autocomplete-popup.slash-popup) {
		display: flex;
		min-width: 230px;
		max-height: 340px;
		flex-direction: column;
		overflow-y: auto;
		padding: 2px;
		border: 1px solid #e5e8e6;
		border-radius: 8px;
		background: var(--color-surface);
		box-shadow: 0 3px 10px rgb(25 38 32 / 7%);
	}
	:global(prosekit-autocomplete-popup.slash-popup:focus),
	:global(prosekit-autocomplete-popup.slash-popup:focus-visible),
	:global(prosekit-autocomplete-popup.slash-popup),
	:global(prosekit-autocomplete-positioner.slash-positioner),
	:global(prosekit-autocomplete-popup.slash-popup *) { outline: none !important; }
	:global(prosekit-autocomplete-popup.slash-popup prosekit-autocomplete-item) {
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
	:global(prosekit-autocomplete-popup.slash-popup prosekit-autocomplete-item[data-highlighted]) { background: var(--color-selected); }
	:global(prosekit-autocomplete-popup.slash-popup small) { color: var(--color-muted); font-size: var(--text-xs); }
</style>
