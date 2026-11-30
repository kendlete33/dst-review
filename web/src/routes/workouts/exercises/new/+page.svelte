<script lang="ts">
	import ExerciseForm from '$lib/components/workouts/ExerciseForm.svelte';
	import type { PageData, ActionData } from './$types';
	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>
<svelte:head><title>Create exercise · Workouts</title></svelte:head>
<a class="back" href={data.returnTo ?? '/exercises'}>← {data.returnTo ? 'Back to workout' : 'Exercise directory'}</a>
<h1>Create exercise</h1><p class="intro">Add the movement and how you track it. You can add images after saving.</p>
{#if form?.message}<p role="alert" class="message">{form.message}</p>{/if}
<ExerciseForm values={form && 'values' in form ? form.values : {}} fieldErrors={form && 'fieldErrors' in form ? form.fieldErrors : {}} returnTo={data.returnTo} submitLabel={data.returnTo ? 'Save and return to workout' : 'Create exercise'} />
<style>
	.back { color: var(--color-accent); text-underline-offset: 3px; display: inline-block; padding: .5rem 0; } h1 { font-size: clamp(1.6rem, 5vw, 2rem); margin: var(--space-5) 0 var(--space-2); } .intro { color: var(--color-muted); line-height: 1.6; margin-bottom: var(--space-6); max-width: 40rem; } .message { color: var(--color-danger); background: var(--color-danger-soft); padding: var(--space-4); border-radius: var(--radius-md); } .back:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
</style>
