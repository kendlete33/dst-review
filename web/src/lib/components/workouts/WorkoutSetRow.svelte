<script module lang="ts">
	import type { WorkoutSet } from '$lib/server/workout-store';
	export type SetDraft = Pick<WorkoutSet, 'plannedReps' | 'plannedWeight' | 'plannedDurationSeconds' | 'actualReps' | 'actualWeight' | 'actualDurationSeconds' | 'completed'> & { key: string; id?: string; weightUnit: 'kg'; durationUnit: 's' };
</script>
<script lang="ts">
	import type { ActualSetInput } from '$lib/server/workout-input';
	let { set, index, count, timed, editable, busy, onTarget, onResult, onUndo, onMove, onRemove }: {
		set: SetDraft; index: number; count: number; timed: boolean; editable: boolean; busy: boolean;
		onTarget: (field: 'plannedReps' | 'plannedWeight' | 'plannedDurationSeconds', value: number | null) => void;
		onResult: (actual: ActualSetInput) => void; onUndo: () => void; onMove: (offset: number) => void; onRemove: () => void;
	} = $props();
	let reps = $state<number | null>(null);
	let weight = $state<number | null>(null);
	let seconds = $state<number | null>(null);
	$effect(() => { reps = set.completed ? set.actualReps : editable ? set.plannedReps : null; weight = set.completed ? set.actualWeight : editable ? set.plannedWeight : null; seconds = set.completed ? set.actualDurationSeconds : editable ? set.plannedDurationSeconds : null; });
	const amount = (event: Event & { currentTarget: HTMLInputElement }) => event.currentTarget.value === '' ? null : Number(event.currentTarget.value);
	function record() { onResult(timed ? { actualDurationSeconds: seconds } : { actualReps: reps, actualWeight: weight }); }
</script>

<section class="set" class:completed={set.completed} aria-label={`Set ${index + 1}`}>
	<div class="set-heading"><h3>Set {index + 1}</h3><span class="status">{set.completed ? 'Complete' : 'Planned · not complete'}</span></div>
	<div class="measurements">
		<fieldset disabled={!editable || busy}><legend>Target</legend>
			{#if timed}<label>Seconds<input type="number" min="0" max="31536000" step="1" value={set.plannedDurationSeconds ?? ''} oninput={(event) => onTarget('plannedDurationSeconds', amount(event))} /></label>
			{:else}<label>Reps<input type="number" min="0" max="100000" step="1" value={set.plannedReps ?? ''} oninput={(event) => onTarget('plannedReps', amount(event))} /></label><label>Weight (kg)<input type="number" min="0" max="100000" step="any" value={set.plannedWeight ?? ''} oninput={(event) => onTarget('plannedWeight', amount(event))} /></label>{/if}
		</fieldset>
		<fieldset disabled={!editable || busy}><legend>{set.completed ? 'Recorded result' : editable ? 'Result to record' : 'No result recorded'}</legend>
			{#if timed}<label>Seconds<input type="number" min="0" max="31536000" step="1" value={seconds ?? ''} oninput={(event) => seconds = amount(event)} onchange={() => { if (set.completed) record(); }} /></label>
			{:else}<label>Reps<input type="number" min="0" max="100000" step="1" value={reps ?? ''} oninput={(event) => reps = amount(event)} onchange={() => { if (set.completed) record(); }} /></label><label>Weight (kg)<input type="number" min="0" max="100000" step="any" value={weight ?? ''} oninput={(event) => weight = amount(event)} onchange={() => { if (set.completed) record(); }} /></label>{/if}
		</fieldset>
	</div>
	{#if editable}<div class="actions"><button type="button" class:secondary={set.completed} disabled={busy} onclick={record}>{set.completed ? 'Save result' : 'Complete set'}</button>{#if set.completed}<button type="button" class="quiet" disabled={busy} onclick={onUndo}>Undo completion</button>{/if}</div><div class="order"><button type="button" class="quiet" disabled={busy || index === 0} onclick={() => onMove(-1)} aria-label={`Move set ${index + 1} earlier`}>Earlier</button><button type="button" class="quiet" disabled={busy || index === count - 1} onclick={() => onMove(1)} aria-label={`Move set ${index + 1} later`}>Later</button><button type="button" class="quiet danger" disabled={busy} onclick={onRemove}>Remove set</button></div>{/if}
</section>

<style>
	.set { border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: var(--space-4); min-width: 0; } .set.completed { border-color: var(--color-accent); }
	.set-heading { display: flex; justify-content: space-between; align-items: baseline; gap: var(--space-2); flex-wrap: wrap; } h3 { margin: 0; font-size: 1rem; } .status { color: var(--color-muted); font-size: var(--text-sm); } .completed .status { color: var(--color-accent); }
	.measurements { display: grid; gap: var(--space-4); margin-top: var(--space-3); } fieldset { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-3); padding: 0; margin: 0; border: 0; min-width: 0; } legend { font-size: var(--text-sm); font-weight: 600; padding: 0 0 var(--space-2); } label { display: grid; gap: var(--space-1); font-size: var(--text-sm); color: var(--color-muted); }
	input { width: 100%; min-width: 0; min-height: 44px; padding: .65rem; border: 1px solid var(--color-control-border); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text); font: inherit; font-size: 1rem; } input:disabled { opacity: 1; color: var(--color-text); background: transparent; }
	.actions, .order { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-3); } .order { border-top: 1px solid var(--color-border); padding-top: var(--space-2); }
	button { min-height: 44px; padding: .65rem .8rem; border: 1px solid transparent; border-radius: var(--radius-md); font: inherit; font-weight: 600; background: var(--color-accent); color: var(--color-on-accent); cursor: pointer; } button.secondary { border-color: var(--color-control-border); background: var(--color-surface); color: var(--color-accent); } button.quiet { background: transparent; color: var(--color-accent); font-size: var(--text-sm); padding: .5rem; } button.danger { color: var(--color-danger); } button:disabled { opacity: .5; cursor: default; }
	:where(input, button):focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
	@media(min-width: 600px) { .measurements { grid-template-columns: 1fr 1fr; } }
</style>
