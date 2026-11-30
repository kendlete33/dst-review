<script lang="ts">
	import { useEditor } from 'prosekit/svelte';
	import type { BasicExtension } from 'prosekit/basic';

	const editor = useEditor<BasicExtension>({ update: true });
	const languages = [
		['', 'Plain text'], ['javascript', 'JavaScript'], ['typescript', 'TypeScript'],
		['json', 'JSON'], ['html', 'HTML'], ['css', 'CSS'], ['bash', 'Bash'],
		['markdown', 'Markdown'], ['python', 'Python'], ['sql', 'SQL'], ['go', 'Go']
	] as const;
	let codeBlockContext = $derived.by(() => {
		const from = $editor.state.selection.$from;
		const node = from.parent.type.name === 'codeBlock' ? from.parent : null;
		return node ? { language: String(node.attrs.language ?? '') } : null;
	});
	let language = $derived(codeBlockContext?.language ?? '');
	let controlRoot = $state<HTMLDivElement>();

	$effect(() => {
		const currentEditor = $editor;
		const root = controlRoot;
		if (!codeBlockContext || !root) return;
		const from = currentEditor.state.selection.$from;
		const block = currentEditor.view.nodeDOM(from.before());
		const frame = root.parentElement;
		if (!(block instanceof HTMLElement) || !frame) return;
		const blockRect = block.getBoundingClientRect();
		const frameRect = frame.getBoundingClientRect();
		root.style.left = `${blockRect.left - frameRect.left}px`;
		root.style.left = `${blockRect.right - frameRect.left}px`;
		root.style.top = `${blockRect.bottom - frameRect.top}px`;
	});

	function changeLanguage(event: Event) {
		const next = (event.currentTarget as HTMLSelectElement).value;
		$editor.commands.setCodeBlockAttrs({ language: next });
	}
</script>

{#if codeBlockContext}
	<div class="code-block-controls" bind:this={controlRoot}>
	<label class="code-language-control">
		<span class="sr-only">Code language</span>
		<select aria-label="Code language" value={language} onchange={changeLanguage}>
			{#each languages as [value, label] (value)}<option {value}>{label}</option>{/each}
		</select>
	</label>
	</div>
{/if}

<style>
	.code-block-controls {
		position: absolute;
		z-index: 2;
		transform: translate(-100%, 1px);
	}
	.code-language-control {
		display: block;
	}
	.code-language-control select {
		border: 0;
		border-radius: 5px;
		padding: 4px 22px 4px 8px;
		background: #fff;
		color: #4b5550;
		font: inherit;
		font-size: 0.78rem;
		cursor: pointer;
	}
</style>
