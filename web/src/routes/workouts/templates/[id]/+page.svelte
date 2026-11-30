<script lang="ts">
	import { enhance } from '$app/forms';
	import TemplateForm from '$lib/components/workouts/TemplateForm.svelte';
	import type { PageData, ActionData } from './$types';
	let { data, form }: { data: PageData; form: ActionData } = $props();
</script>
<svelte:head><title>{data.template.name} · Workouts</title></svelte:head>
<a class="back" href={data.template.archivedAt ? '/templates?archived=1' : '/templates'}>Back to templates</a>
<header><div><h1>{data.template.name}</h1><p>Edit the name, exercise order and planned targets. Save changes before starting a workout.</p></div>{#if !data.template.archivedAt}<form method="POST" action="?/start"><button type="submit">Start workout</button></form>{/if}</header>
{#if form?.message}<p class="message" class:error={!('success' in form && form.success)} role={'success' in form && form.success ? 'status' : 'alert'}>{form.message}</p>{:else if data.created}<p class="message" role="status">Template created. Start it whenever you are ready.</p>{/if}
{#if data.template.archivedAt}<section class="archive-state"><h2>This template is archived</h2><p>Restore it to start a new workout from this plan.</p><form method="POST" action="?/restore" use:enhance><button class="secondary" type="submit">Restore template</button></form></section>{/if}
<TemplateForm initial={data.template} exercises={data.exercises} action="?/save" errors={form && 'errors' in form ? form.errors : []} />
{#if !data.template.archivedAt}<details class="archive"><summary>Archive template</summary><p>Hide it from available plans. You can restore it from Archived, and previous workouts stay in your history.</p><form method="POST" action="?/archive"><label><input type="checkbox" name="confirm" value="yes" required /> Archive this template</label><button class="danger" type="submit">Archive template</button></form></details>{/if}
<style>
	.back { display: inline-flex; align-items: center; min-height: 44px; color: var(--color-accent); text-underline-offset: 3px; } header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); flex-wrap: wrap; margin: var(--space-5) 0 var(--space-6); } h1 { margin: 0; font-size: clamp(1.6rem, 5vw, 2rem); overflow-wrap: anywhere; } h2 { font-size: var(--text-lg); margin: 0; } p { color: var(--color-muted); line-height: 1.6; margin: var(--space-2) 0; }
	button { min-height: 44px; padding: .7rem 1rem; border: 1px solid transparent; border-radius: var(--radius-md); background: var(--color-accent); color: var(--color-on-accent); font: inherit; font-weight: 600; cursor: pointer; } .secondary { color: var(--color-accent); border-color: var(--color-control-border); background: var(--color-surface); } .danger { background: var(--color-danger); }
	.message { background: var(--color-selected); color: var(--color-text); padding: var(--space-4); border-radius: var(--radius-md); margin-bottom: var(--space-5); } .archive-state { border-bottom: 1px solid var(--color-border); padding: 0 0 var(--space-5); margin-bottom: var(--space-6); } .archive { border-top: 1px solid var(--color-border); max-width: 46rem; margin-top: var(--space-10); padding-top: var(--space-3); } summary { min-height: 44px; padding: var(--space-3) 0; cursor: pointer; font-weight: 600; color: var(--color-danger); } .archive form { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-4); margin-top: var(--space-4); } .archive label { display: flex; align-items: center; gap: var(--space-2); min-height: 44px; } input[type='checkbox'] { width: 20px; height: 20px; accent-color: var(--color-danger); }
	.message.error { color: var(--color-danger); background: var(--color-danger-soft); }
	:where(a, button, summary, input):focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
</style>
