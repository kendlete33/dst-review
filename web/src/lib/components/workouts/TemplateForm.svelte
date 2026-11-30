<script lang="ts">
	import { enhance } from '$app/forms';
	import { onMount } from 'svelte';
	import type { Exercise } from '$lib/server/exercise-store';
	import type { WorkoutPlanItemInput } from '$lib/server/workout-input';
	import type { WorkoutTemplateItem } from '$lib/server/template-store';

	type InitialItem = WorkoutTemplateItem;
	type InitialPlan = { name?: string; notes?: string | null; items?: InitialItem[] };
	type DraftItem = WorkoutPlanItemInput & { key: string; exerciseName: string };
	let { initial = {}, exercises, action = '', submitLabel = 'Save template', errors = [] }: {
		initial?: InitialPlan; exercises: Exercise[]; action?: string; submitLabel?: string; errors?: string[];
	} = $props();
	const modeLabels = { sets_reps_weight: 'Sets, reps & weight', timed_sets: 'Timed sets', distance: 'Distance', distance_duration: 'Distance & time' };
	const toDraft = (plan: InitialPlan) => ({
		name: plan.name ?? '', notes: plan.notes ?? '',
		items: (plan.items ?? []).map((item, index): DraftItem => ({
			key: item.id ?? `initial-${index}`, id: item.id, exerciseId: item.exerciseId, exerciseName: item.exerciseName ?? 'Exercise', trackingMode: item.trackingMode,
			plannedDistance: item.plannedDistance ?? null, plannedDurationSeconds: item.plannedDurationSeconds ?? null,
			weightUnit: 'kg', distanceUnit: 'm', durationUnit: 's', notes: item.notes ?? null,
			sets: item.sets.map((set): WorkoutPlanItemInput['sets'][number] => ({ plannedReps: set.plannedReps, plannedWeight: set.plannedWeight, plannedDurationSeconds: set.plannedDurationSeconds, weightUnit: 'kg', durationUnit: 's' }))
		}))
	});
	let draft = $state(toDraft(initial));
	let selectedExercise = $state('');
	let ready = $state(false);
	let pending = $state(false);
	let sequence = 0;
	$effect(() => { draft = toDraft(initial); });
	onMount(() => { ready = true; });
	const totalSets = $derived(draft.items.reduce((sum, item) => sum + item.sets.length, 0));
	const planItems = $derived(draft.items.map(({ key, exerciseName, ...item }) => item));
	const numberValue = (event: Event & { currentTarget: HTMLInputElement }) => event.currentTarget.value === '' ? null : Number(event.currentTarget.value);
	function move<T>(items: T[], index: number, offset: number): T[] {
		const next = [...items];
		const destination = index + offset;
		if (destination < 0 || destination >= next.length) return next;
		[next[index], next[destination]] = [next[destination], next[index]];
		return next;
	}
	function newSet(mode: string, exercise?: Exercise): WorkoutPlanItemInput['sets'][number] {
		return { plannedReps: mode === 'sets_reps_weight' ? exercise?.defaultReps ?? null : null, plannedWeight: mode === 'sets_reps_weight' ? exercise?.defaultWeight ?? null : null, plannedDurationSeconds: mode === 'timed_sets' ? exercise?.defaultDurationSeconds ?? null : null, weightUnit: 'kg', durationUnit: 's' };
	}
	function addExercise() {
		const exercise = exercises.find((entry) => entry.id === selectedExercise);
		if (!exercise || draft.items.length >= 100) return;
		const setBased = exercise.trackingMode === 'sets_reps_weight' || exercise.trackingMode === 'timed_sets';
		const count = setBased ? Math.min(exercise.defaultSetCount ?? 1, 1000 - totalSets) : 0;
		draft.items.push({ key: `new-${sequence++}`, exerciseId: exercise.id, exerciseName: exercise.name, trackingMode: exercise.trackingMode,
			plannedDistance: setBased ? null : exercise.defaultDistance, plannedDurationSeconds: exercise.trackingMode === 'distance_duration' ? exercise.defaultDurationSeconds : null,
			weightUnit: 'kg', distanceUnit: 'm', durationUnit: 's', notes: null, sets: Array.from({ length: count }, () => newSet(exercise.trackingMode, exercise)) });
		selectedExercise = '';
	}
	function changeMode(item: DraftItem, mode: WorkoutPlanItemInput['trackingMode']) {
		const otherSets = totalSets - item.sets.length;
		item.trackingMode = mode;
		item.plannedDistance = null;
		item.plannedDurationSeconds = null;
		item.sets = item.trackingMode === 'sets_reps_weight' || item.trackingMode === 'timed_sets' ? (otherSets < 1000 ? [newSet(item.trackingMode)] : []) : [];
	}
	function addSet(item: DraftItem) {
		if (item.sets.length >= 100 || totalSets >= 1000) return;
		const previous = item.sets.at(-1);
		item.sets.push(previous ? { ...previous } : newSet(item.trackingMode));
	}
</script>

<form method="POST" {action} aria-busy={pending} use:enhance={() => {
	pending = true;
	return async ({ update }) => { try { await update({ reset: false }); } finally { pending = false; } };
}}>
	<input type="hidden" name="items" value={JSON.stringify(planItems)} />
	{#if errors.length}<div class="errors" role="alert"><p>Check these template details:</p><ul>{#each errors as message}<li>{message}</li>{/each}</ul></div>{/if}
	<noscript><p class="notice">Enable JavaScript to build and edit a template.</p></noscript>
	<fieldset class="editor" disabled={!ready || pending}>
		<legend class="sr-only">Template details and planned exercises</legend>
		<label for="template-name">Template name</label>
		<input id="template-name" name="name" bind:value={draft.name} required maxlength="200" autocomplete="off" placeholder="For example, morning mobility" />
		<label for="template-notes">Plan notes <span class="optional">optional</span></label>
		<textarea id="template-notes" name="notes" bind:value={draft.notes} maxlength="10000" rows="3" />
		<section class="plan" aria-labelledby="planned-exercises">
			<h2 id="planned-exercises">Planned exercises</h2>
			<p class="hint">Put movements in order and set your targets. Leave a target blank when it varies.</p>
			{#if draft.items.length}
				<ol class="items">
					{#each draft.items as item, itemIndex (item.key)}
						<li class="item">
							<div class="item-heading"><h3>{itemIndex + 1}. {item.exerciseName}</h3><div class="order-actions"><button type="button" class="quiet" disabled={itemIndex === 0} onclick={() => draft.items = move(draft.items, itemIndex, -1)} aria-label={`Move ${item.exerciseName} earlier`}>Earlier</button><button type="button" class="quiet" disabled={itemIndex === draft.items.length - 1} onclick={() => draft.items = move(draft.items, itemIndex, 1)} aria-label={`Move ${item.exerciseName} later`}>Later</button><button type="button" class="quiet danger" onclick={() => draft.items.splice(itemIndex, 1)} aria-label={`Remove ${item.exerciseName} from template`}>Remove</button></div></div>
							<label for={`mode-${item.key}`}>Tracking</label>
							<select id={`mode-${item.key}`} value={item.trackingMode} onchange={(event) => changeMode(item, event.currentTarget.value as WorkoutPlanItemInput['trackingMode'])}>{#each Object.entries(modeLabels) as [value, label]}<option {value}>{label}</option>{/each}</select>
							{#if item.trackingMode === 'sets_reps_weight' || item.trackingMode === 'timed_sets'}
								<div class="sets">{#each item.sets as set, setIndex}
									<fieldset class="set"><legend>Set {setIndex + 1}</legend><div class="targets">
										{#if item.trackingMode === 'sets_reps_weight'}<label>Reps<input type="number" min="0" max="100000" step="1" value={set.plannedReps ?? ''} oninput={(event) => set.plannedReps = numberValue(event)} /></label><label>Weight (kg)<input type="number" min="0" max="100000" step="any" value={set.plannedWeight ?? ''} oninput={(event) => set.plannedWeight = numberValue(event)} /></label>{:else}<label>Time (seconds)<input type="number" min="0" max="31536000" step="1" value={set.plannedDurationSeconds ?? ''} oninput={(event) => set.plannedDurationSeconds = numberValue(event)} /></label>{/if}
									</div><div class="set-actions"><button type="button" class="quiet" disabled={setIndex === 0} onclick={() => item.sets = move(item.sets, setIndex, -1)} aria-label={`Move set ${setIndex + 1} earlier for ${item.exerciseName}`}>Earlier</button><button type="button" class="quiet" disabled={setIndex === item.sets.length - 1} onclick={() => item.sets = move(item.sets, setIndex, 1)} aria-label={`Move set ${setIndex + 1} later for ${item.exerciseName}`}>Later</button><button type="button" class="quiet danger" onclick={() => item.sets.splice(setIndex, 1)} aria-label={`Remove set ${setIndex + 1} from ${item.exerciseName}`}>Remove set</button></div></fieldset>
								{/each}</div>
								<button type="button" class="secondary" onclick={() => addSet(item)} disabled={item.sets.length >= 100 || totalSets >= 1000}>Add set</button>
							{:else}
								<div class="targets"><label>Distance (metres)<input type="number" min="0" max="1000000000" step="any" value={item.plannedDistance ?? ''} oninput={(event) => item.plannedDistance = numberValue(event)} /></label>{#if item.trackingMode === 'distance_duration'}<label>Time (seconds)<input type="number" min="0" max="31536000" step="1" value={item.plannedDurationSeconds ?? ''} oninput={(event) => item.plannedDurationSeconds = numberValue(event)} /></label>{/if}</div>
							{/if}
							<label class="item-notes">Exercise notes <span class="optional">optional</span><textarea rows="2" maxlength="10000" value={item.notes ?? ''} oninput={(event) => item.notes = event.currentTarget.value} /></label>
						</li>
					{/each}
				</ol>
			{:else}<p class="empty">No exercises yet. Choose one below to build this plan.</p>{/if}
			{#if exercises.length}<div class="add-exercise"><label for="template-exercise">Add an exercise</label><div><select id="template-exercise" bind:value={selectedExercise}><option value="">Choose from your directory</option>{#each exercises as exercise (exercise.id)}<option value={exercise.id}>{exercise.name}</option>{/each}</select><button type="button" class="secondary" onclick={addExercise} disabled={!selectedExercise || draft.items.length >= 100}>Add exercise</button></div></div>{:else}<p class="notice">Your directory has no available exercises. <a href="/exercises/new">Create an exercise</a> to use in a template.</p>{/if}
		</section>
		<div class="form-actions"><button type="submit">{pending ? 'Saving…' : submitLabel}</button><a href="/templates">Cancel</a></div>
	</fieldset>
</form>

<style>
	form { max-width: 46rem; } .editor { display: grid; gap: var(--space-2); border: 0; padding: 0; margin: 0; min-width: 0; }
	label, legend { font-weight: 600; line-height: 1.5; } .editor > label:not(:first-of-type) { margin-top: var(--space-4); }
	input, select, textarea { width: 100%; min-width: 0; min-height: 44px; padding: .7rem .8rem; border: 1px solid var(--color-control-border); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text); font: inherit; font-size: 1rem; }
	textarea { resize: vertical; } .optional, .hint { color: var(--color-muted); font-size: var(--text-sm); font-weight: 400; } .hint { line-height: 1.6; margin: var(--space-2) 0 var(--space-4); }
	.plan { margin-top: var(--space-6); } h2 { font-size: 1.25rem; margin: 0; } h3 { font-size: var(--text-lg); margin: 0; overflow-wrap: anywhere; }
	.items { list-style: none; padding: 0; margin: 0; } .item { padding: var(--space-6) 0; border-top: 1px solid var(--color-border); } .item-heading { margin-bottom: var(--space-4); } .order-actions, .set-actions { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; margin-top: var(--space-2); }
	.item > select { margin-top: var(--space-2); max-width: 24rem; } .sets { margin: var(--space-4) 0; display: grid; gap: var(--space-4); } .set { margin: 0; padding: var(--space-3) 0 0; border: 0; border-top: 1px solid var(--color-border); min-width: 0; } .set legend { padding-right: var(--space-3); font-size: var(--text-sm); }
	.targets { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 130px), 1fr)); gap: var(--space-3); margin-top: var(--space-3); max-width: 30rem; } .targets label { font-size: var(--text-sm); } .targets input, .item-notes textarea { margin-top: var(--space-2); }
	.item-notes { display: block; margin-top: var(--space-5); } .add-exercise { margin-top: var(--space-5); } .add-exercise > div { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-2); } .add-exercise select { flex: 1 1 15rem; }
	button { min-height: 44px; padding: .7rem 1rem; border: 1px solid transparent; border-radius: var(--radius-md); background: var(--color-accent); color: var(--color-on-accent); font: inherit; font-weight: 600; cursor: pointer; } button.secondary { border-color: var(--color-control-border); color: var(--color-accent); background: var(--color-surface); } button.quiet { background: transparent; color: var(--color-accent); padding: .5rem .6rem; font-size: var(--text-sm); } button.danger { color: var(--color-danger); } button:disabled { opacity: .5; cursor: default; } button:not(:disabled):hover { background: var(--color-accent-hover); color: var(--color-on-accent); }
	.form-actions { display: flex; align-items: center; gap: var(--space-5); flex-wrap: wrap; margin-top: var(--space-6); } a { color: var(--color-accent); text-underline-offset: 3px; }
	.empty, .notice { color: var(--color-muted); line-height: 1.6; padding: var(--space-4) 0; } .errors { color: var(--color-danger); background: var(--color-danger-soft); padding: var(--space-4); border-radius: var(--radius-md); margin-bottom: var(--space-5); } .errors p { margin: 0; } .errors ul { padding-left: var(--space-5); margin-bottom: 0; }
	.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
	:where(input, select, textarea, button, a):focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
</style>
