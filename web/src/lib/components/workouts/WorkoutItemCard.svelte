<script module lang="ts">
	import type { WorkoutItem } from '$lib/server/workout-store';
	import type { SetDraft } from './WorkoutSetRow.svelte';
	export type ItemDraft = Pick<WorkoutItem, 'exerciseId' | 'exerciseName' | 'exerciseInstructions' | 'exerciseImages' | 'trackingMode' | 'plannedDistance' | 'plannedDurationSeconds' | 'actualDistance' | 'actualDurationSeconds' | 'completed' | 'notes'> & { key: string; id?: string; weightUnit: 'kg'; distanceUnit: 'm'; durationUnit: 's'; sets: SetDraft[] };
</script>
<script lang="ts">
	import ExerciseGallery from './ExerciseGallery.svelte';
	import WorkoutSetRow from './WorkoutSetRow.svelte';
	import type { ActualActivityInput, ActualSetInput } from '$lib/server/workout-input';
	let { item = $bindable(), index, count, editable, busy, canAddSet, onChange, onMove, onRemove, onAddSet, onMoveSet, onRemoveSet, onSetResult, onSetUndo, onActivityResult, onActivityUndo }: {
		item: ItemDraft; index: number; count: number; editable: boolean; busy: boolean; canAddSet: boolean;
		onChange: () => void; onMove: (offset: number) => void; onRemove: () => void; onAddSet: () => void;
		onMoveSet: (key: string, offset: number) => void; onRemoveSet: (key: string) => void;
		onSetResult: (key: string, actual: ActualSetInput) => void; onSetUndo: (key: string) => void;
		onActivityResult: (actual: ActualActivityInput) => void; onActivityUndo: () => void;
	} = $props();
	const setBased = $derived(item.trackingMode === 'sets_reps_weight' || item.trackingMode === 'timed_sets');
	const completedSets = $derived(item.sets.filter((set) => set.completed).length);
	let distance = $state<number | null>(null);
	let seconds = $state<number | null>(null);
	$effect(() => { distance = item.completed ? item.actualDistance : editable ? item.plannedDistance : null; seconds = item.completed ? item.actualDurationSeconds : editable ? item.plannedDurationSeconds : null; });
	const amount = (event: Event & { currentTarget: HTMLInputElement }) => event.currentTarget.value === '' ? null : Number(event.currentTarget.value);
	function recordActivity() { onActivityResult(item.trackingMode === 'distance_duration' ? { actualDistance: distance, actualDurationSeconds: seconds } : { actualDistance: distance }); }
</script>

<article class="workout-item">
	<header><div><h2>{index + 1}. {item.exerciseName}</h2><p class="progress">{setBased ? `${completedSets} of ${item.sets.length} sets complete` : item.completed ? 'Activity complete' : 'Planned activity · not complete'}</p></div></header>
	{#if editable}<div class="order"><button type="button" disabled={busy || index === 0} onclick={() => onMove(-1)} aria-label={`Move ${item.exerciseName} earlier`}>Earlier</button><button type="button" disabled={busy || index === count - 1} onclick={() => onMove(1)} aria-label={`Move ${item.exerciseName} later`}>Later</button><button type="button" class="danger" disabled={busy} onclick={onRemove}>Remove exercise</button></div>{/if}
	{#if item.exerciseInstructions}<details class="instructions"><summary>Instructions</summary><p>{item.exerciseInstructions}</p></details>{/if}
	{#if item.exerciseImages.length}<ExerciseGallery images={item.exerciseImages} exerciseName={item.exerciseName} collapsed />{/if}
	{#if setBased}
		<div class="sets">{#each item.sets as set, setIndex (set.key)}<WorkoutSetRow {set} index={setIndex} count={item.sets.length} timed={item.trackingMode === 'timed_sets'} {editable} {busy} onTarget={(field, value) => { set[field] = value; onChange(); }} onResult={(actual) => onSetResult(set.key, actual)} onUndo={() => onSetUndo(set.key)} onMove={(offset) => onMoveSet(set.key, offset)} onRemove={() => onRemoveSet(set.key)} />{/each}</div>
		{#if editable}<button type="button" class="secondary" disabled={busy || !canAddSet} onclick={onAddSet}>Add set</button>{/if}
	{:else}
		<section class="activity" class:completed={item.completed} aria-label="Activity targets and result">
			<div class="activity-fields"><fieldset disabled={!editable || busy}><legend>Target</legend><label>Distance (metres)<input type="number" min="0" max="1000000000" step="any" value={item.plannedDistance ?? ''} oninput={(event) => { item.plannedDistance = amount(event); onChange(); }} /></label>{#if item.trackingMode === 'distance_duration'}<label>Time (seconds)<input type="number" min="0" max="31536000" step="1" value={item.plannedDurationSeconds ?? ''} oninput={(event) => { item.plannedDurationSeconds = amount(event); onChange(); }} /></label>{/if}</fieldset>
			<fieldset disabled={!editable || busy}><legend>{item.completed ? 'Recorded result' : editable ? 'Result to record' : 'No result recorded'}</legend><label>Distance (metres)<input type="number" min="0" max="1000000000" step="any" value={distance ?? ''} oninput={(event) => distance = amount(event)} onchange={() => { if (item.completed) recordActivity(); }} /></label>{#if item.trackingMode === 'distance_duration'}<label>Time (seconds)<input type="number" min="0" max="31536000" step="1" value={seconds ?? ''} oninput={(event) => seconds = amount(event)} onchange={() => { if (item.completed) recordActivity(); }} /></label>{/if}</fieldset></div>
			{#if editable}<div class="activity-actions"><button type="button" disabled={busy} onclick={recordActivity}>{item.completed ? 'Save result' : 'Complete activity'}</button>{#if item.completed}<button type="button" class="quiet" disabled={busy} onclick={onActivityUndo}>Undo completion</button>{/if}</div>{/if}
		</section>
	{/if}
	<label class="notes">Exercise notes <span>optional</span><textarea rows="2" maxlength="10000" value={item.notes ?? ''} disabled={!editable || busy} oninput={(event) => { item.notes = event.currentTarget.value; onChange(); }} /></label>
</article>

<style>
	.workout-item { padding: var(--space-6) 0; border-top: 1px solid var(--color-border); min-width: 0; } h2 { font-size: 1.3rem; line-height: 1.3; margin: 0; overflow-wrap: anywhere; } .progress { color: var(--color-accent); font-size: var(--text-sm); margin: var(--space-2) 0 0; }
	.order { display: flex; gap: var(--space-2); flex-wrap: wrap; margin: var(--space-2) 0; } .order button, button.quiet { background: transparent; color: var(--color-accent); font-size: var(--text-sm); padding: .5rem; } .order button.danger { color: var(--color-danger); }
	.instructions { border-top: 1px solid var(--color-border); margin-top: var(--space-4); } summary { min-height: 44px; padding: var(--space-3) 0; cursor: pointer; font-weight: 600; } .instructions p { color: var(--color-muted); line-height: 1.6; white-space: pre-line; overflow-wrap: anywhere; margin: 0 0 var(--space-4); }
	.sets { display: grid; gap: var(--space-3); margin: var(--space-4) 0; } .activity { border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: var(--space-4); margin: var(--space-4) 0; } .activity.completed { border-color: var(--color-accent); } .activity-fields { display: grid; gap: var(--space-4); } fieldset { display: grid; gap: var(--space-3); padding: 0; margin: 0; min-width: 0; border: 0; } legend { font-size: var(--text-sm); font-weight: 600; padding: 0 0 var(--space-2); }
	label { display: grid; gap: var(--space-1); font-size: var(--text-sm); color: var(--color-muted); } input, textarea { width: 100%; min-width: 0; min-height: 44px; padding: .65rem; border: 1px solid var(--color-control-border); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text); font: inherit; font-size: 1rem; } input:disabled, textarea:disabled { opacity: 1; color: var(--color-text); background: transparent; } textarea { resize: vertical; } .notes { margin-top: var(--space-4); } .notes span { font-weight: 400; } .activity-actions { display: flex; gap: var(--space-2); flex-wrap: wrap; margin-top: var(--space-3); }
	button { min-height: 44px; padding: .65rem .8rem; border: 1px solid transparent; border-radius: var(--radius-md); font: inherit; font-weight: 600; background: var(--color-accent); color: var(--color-on-accent); cursor: pointer; } button.secondary { border-color: var(--color-control-border); background: var(--color-surface); color: var(--color-accent); } button:disabled { opacity: .5; cursor: default; }
	:where(input, textarea, button, summary):focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
	@media(min-width: 600px) { .activity-fields { grid-template-columns: 1fr 1fr; } }
</style>
