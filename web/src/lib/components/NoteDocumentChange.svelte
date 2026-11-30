<script lang="ts">
	import { useDocChange, useEditor } from 'prosekit/svelte';

	let { onchange }: { onchange: (document: Record<string, unknown>) => void } = $props();
	const editor = useEditor();

	useDocChange((document) => onchange(document.toJSON() as unknown as Record<string, unknown>), { editor: $editor });
</script>
