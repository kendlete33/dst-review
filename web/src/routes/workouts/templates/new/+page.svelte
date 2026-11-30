<script lang="ts">
	import TemplateForm from '$lib/components/workouts/TemplateForm.svelte';
	import type { PageData, ActionData } from './$types';
	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>
<svelte:head><title>Create template · Workouts</title></svelte:head>
<a class="back" href="/templates">Back to templates</a>
<h1>Create template</h1><p class="intro">Choose the exercises and targets you want ready next time.</p>
{#if form?.message}<p class="message" role="alert">{form.message}</p>{/if}
<TemplateForm exercises={data.exercises} submitLabel="Create template" errors={form && 'errors' in form ? form.errors : []} />
<style>
	.back { display: inline-flex; align-items: center; min-height: 44px; color: var(--color-accent); text-underline-offset: 3px; } h1 { font-size: clamp(1.6rem, 5vw, 2rem); margin: var(--space-5) 0 var(--space-2); } .intro { color: var(--color-muted); line-height: 1.6; max-width: 40rem; margin-bottom: var(--space-6); } .message { padding: var(--space-4); color: var(--color-danger); background: var(--color-danger-soft); border-radius: var(--radius-md); } .back:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
</style>
