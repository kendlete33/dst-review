<script lang="ts">
	import { deserialize } from '$app/forms';
	import { beforeNavigate, goto } from '$app/navigation';
	import { onDestroy, onMount } from 'svelte';
	import WorkoutItemCard, { type ItemDraft } from '$lib/components/workouts/WorkoutItemCard.svelte';
	import type { SetDraft } from '$lib/components/workouts/WorkoutSetRow.svelte';
	import type { WorkoutDetail, WorkoutItem, WorkoutSet } from '$lib/server/workout-store';
	import type { ActualActivityInput, ActualSetInput } from '$lib/server/workout-input';
	import type { Exercise } from '$lib/server/exercise-store';
	import type { PageData, ActionData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	const toDraft = (workout: WorkoutDetail): ItemDraft[] => workout.items.map((item) => ({
		key: item.id, id: item.id, exerciseId: item.exerciseId, exerciseName: item.exerciseName,
		exerciseInstructions: item.exerciseInstructions, exerciseImages: item.exerciseImages, trackingMode: item.trackingMode,
		plannedDistance: item.plannedDistance, plannedDurationSeconds: item.plannedDurationSeconds,
		actualDistance: item.actualDistance, actualDurationSeconds: item.actualDurationSeconds, completed: item.completed,
		weightUnit: 'kg', distanceUnit: 'm', durationUnit: 's', notes: item.notes,
		sets: item.sets.map((set) => ({ key: set.id, id: set.id, plannedReps: set.plannedReps, plannedWeight: set.plannedWeight,
			plannedDurationSeconds: set.plannedDurationSeconds, actualReps: set.actualReps, actualWeight: set.actualWeight,
			actualDurationSeconds: set.actualDurationSeconds, completed: set.completed, weightUnit: 'kg', durationUnit: 's' }))
	}));
	let items = $state(toDraft(data.workout));
	let notes = $state(data.workout.notes ?? '');
	let selectedExercise = $state(data.selectedExerciseId ?? '');
	let ready = $state(false);
	let saving = $state(false);
	let resultBusy = $state(false);
	let saveError = $state('');
	let message = $state('');
	let templateName = $state('');
	let templateId = $state('');
	let editVersion = $state(0);
	let savedVersion = $state(0);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let savePromise: Promise<boolean> | null = null;
	let actionNavigation = false;
	const active = $derived(data.workout.status === 'active');
	const dirty = $derived(editVersion !== savedVersion);
	const totalSets = $derived(items.reduce((sum, item) => sum + item.sets.length, 0));
	const total = $derived(items.reduce((sum, item) => sum + (item.trackingMode === 'sets_reps_weight' || item.trackingMode === 'timed_sets' ? item.sets.length : 1), 0));
	const completed = $derived(items.reduce((sum, item) => sum + (item.trackingMode === 'sets_reps_weight' || item.trackingMode === 'timed_sets' ? item.sets.filter((set) => set.completed).length : Number(item.completed)), 0));
	$effect(() => { items = toDraft(data.workout); notes = data.workout.notes ?? ''; selectedExercise = data.selectedExerciseId ?? ''; editVersion = 0; savedVersion = 0; });
	onMount(() => { ready = true; });
	onDestroy(() => { if (timer) clearTimeout(timer); });
	beforeNavigate((navigation) => {
		if (actionNavigation) return;
		if (resultBusy) { navigation.cancel(); message = 'Wait for the current result to finish saving, then try again.'; return; }
		if (!dirty && !saving) return;
		navigation.cancel();
		if (!navigation.willUnload && navigation.to) {
			const destination = navigation.to.url;
			void flushPlan().then((saved) => { if (saved) void goto(destination); });
		}
	});

	type Payload = { message?: string; workout?: WorkoutDetail; set?: WorkoutSet; item?: Omit<WorkoutItem, 'sets'>; templateId?: string };
	async function post(action: string, fields: Record<string, string>): Promise<Payload> {
		const body = new FormData();
		for (const [key, value] of Object.entries(fields)) body.set(key, value);
		const response = await fetch(`?/${action}`, { method: 'POST', body, headers: { accept: 'application/json', 'x-sveltekit-action': 'true' } });
		if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Your session may have expired. Reload the page before continuing.');
		const result = deserialize(await response.text());
		if (result.type === 'redirect') { actionNavigation = true; try { await goto(result.location, { invalidateAll: true }); } finally { actionNavigation = false; } return {}; }
		if (result.type === 'failure') throw new Error(String((result.data as Payload | undefined)?.message ?? 'The change could not be saved.'));
		if (result.type === 'error') throw new Error('The change could not be saved. Please try again.');
		return (result.data ?? {}) as Payload;
	}
	function changed() {
		editVersion += 1;
		saveError = '';
		if (timer) clearTimeout(timer);
		timer = setTimeout(() => { void flushPlan(); }, 400);
	}
	function planItems() {
		return items.map((item) => ({ id: item.id, exerciseId: item.exerciseId, trackingMode: item.trackingMode,
			plannedDistance: item.plannedDistance, plannedDurationSeconds: item.plannedDurationSeconds, weightUnit: item.weightUnit,
			distanceUnit: item.distanceUnit, durationUnit: item.durationUnit, notes: item.notes,
			sets: item.sets.map((set) => ({ id: set.id, plannedReps: set.plannedReps, plannedWeight: set.plannedWeight, plannedDurationSeconds: set.plannedDurationSeconds, weightUnit: set.weightUnit, durationUnit: set.durationUnit })) }));
	}
	function flushPlan(): Promise<boolean> {
		if (timer) { clearTimeout(timer); timer = undefined; }
		if (savePromise) return savePromise;
		if (!dirty) return Promise.resolve(true);
		saving = true;
		savePromise = (async () => {
			try {
				while (savedVersion !== editVersion) {
					const version = editVersion;
					const keys = items.map((item) => ({ key: item.key, sets: item.sets.map((set) => set.key) }));
					const result = await post('plan', { notes, items: JSON.stringify(planItems()) });
					if (!result.workout) throw new Error('The saved workout could not be read. Reload before editing further.');
					// Assign generated IDs by the submitted order, without overwriting edits made during this request.
					result.workout.items.forEach((saved, index) => {
						const submitted = keys[index];
						const current = items.find((item) => item.key === submitted.key);
						if (!current) return;
						current.id = saved.id; current.exerciseName = saved.exerciseName; current.exerciseInstructions = saved.exerciseInstructions; current.exerciseImages = saved.exerciseImages;
						saved.sets.forEach((set, setIndex) => { const currentSet = current.sets.find((entry) => entry.key === submitted.sets[setIndex]); if (currentSet) currentSet.id = set.id; });
					});
					savedVersion = version;
				}
				saveError = '';
				return true;
			} catch (cause) { saveError = cause instanceof Error ? cause.message : 'The plan could not be saved.'; return false; }
			finally { saving = false; savePromise = null; }
		})();
		return savePromise;
	}
	function move<T>(rows: T[], index: number, offset: number): T[] { const next = [...rows]; const target = index + offset; if (target < 0 || target >= next.length) return next; [next[index], next[target]] = [next[target], next[index]]; return next; }
	function newSet(mode: string, exercise?: Exercise, previous?: SetDraft): SetDraft {
		return { key: crypto.randomUUID(), plannedReps: mode === 'sets_reps_weight' ? previous?.plannedReps ?? exercise?.defaultReps ?? null : null,
			plannedWeight: mode === 'sets_reps_weight' ? previous?.plannedWeight ?? exercise?.defaultWeight ?? null : null,
			plannedDurationSeconds: mode === 'timed_sets' ? previous?.plannedDurationSeconds ?? exercise?.defaultDurationSeconds ?? null : null,
			actualReps: null, actualWeight: null, actualDurationSeconds: null, completed: false, weightUnit: 'kg', durationUnit: 's' };
	}
	function addExercise() {
		const exercise = data.exercises.find((entry) => entry.id === selectedExercise);
		if (!exercise || items.length >= 100) return;
		const setBased = exercise.trackingMode === 'sets_reps_weight' || exercise.trackingMode === 'timed_sets';
		const count = setBased ? Math.min(exercise.defaultSetCount ?? 1, 1000 - totalSets) : 0;
		items.push({ key: crypto.randomUUID(), exerciseId: exercise.id, exerciseName: exercise.name, exerciseInstructions: exercise.instructions, exerciseImages: [], trackingMode: exercise.trackingMode,
			plannedDistance: setBased ? null : exercise.defaultDistance, plannedDurationSeconds: exercise.trackingMode === 'distance_duration' ? exercise.defaultDurationSeconds : null,
			actualDistance: null, actualDurationSeconds: null, completed: false, weightUnit: 'kg', distanceUnit: 'm', durationUnit: 's', notes: null,
			sets: Array.from({ length: count }, () => newSet(exercise.trackingMode, exercise)) });
		selectedExercise = ''; changed();
	}
	function removeItem(key: string) {
		const item = items.find((entry) => entry.key === key);
		if (!item || ((item.completed || item.sets.some((set) => set.completed)) && !confirm('Remove this exercise and its recorded results from the workout?'))) return;
		items = items.filter((entry) => entry.key !== key); changed();
	}
	function removeSet(item: ItemDraft, key: string) {
		const set = item.sets.find((entry) => entry.key === key);
		if (!set || (set.completed && !confirm('Remove this set and its recorded result?'))) return;
		item.sets = item.sets.filter((entry) => entry.key !== key); changed();
	}
	async function recordSet(itemKey: string, setKey: string, actual?: ActualSetInput) {
		if (resultBusy) return;
		resultBusy = true; message = '';
		try {
			if (!(await flushPlan())) return;
			const set = items.find((entry) => entry.key === itemKey)?.sets.find((entry) => entry.key === setKey);
			if (!set?.id) return;
			const result = await post(actual === undefined ? 'undoSet' : 'completeSet', { setId: set.id, ...(actual === undefined ? {} : { actual: JSON.stringify(actual) }) });
			if (result.set) Object.assign(set, { actualReps: result.set.actualReps, actualWeight: result.set.actualWeight, actualDurationSeconds: result.set.actualDurationSeconds, completed: result.set.completed });
			saveError = '';
		}
		catch (cause) { saveError = cause instanceof Error ? cause.message : 'The result could not be saved.'; }
		finally { resultBusy = false; }
	}
	async function recordActivity(itemKey: string, actual?: ActualActivityInput) {
		if (resultBusy) return;
		resultBusy = true; message = '';
		try {
			if (!(await flushPlan())) return;
			const item = items.find((entry) => entry.key === itemKey);
			if (!item?.id) return;
			const result = await post(actual === undefined ? 'undoActivity' : 'completeActivity', { itemId: item.id, ...(actual === undefined ? {} : { actual: JSON.stringify(actual) }) });
			if (result.item) Object.assign(item, { actualDistance: result.item.actualDistance, actualDurationSeconds: result.item.actualDurationSeconds, completed: result.item.completed });
			saveError = '';
		}
		catch (cause) { saveError = cause instanceof Error ? cause.message : 'The result could not be saved.'; }
		finally { resultBusy = false; }
	}
	async function submitAction(event: SubmitEvent, action: string) {
		event.preventDefault();
		const fields = new FormData(event.currentTarget as HTMLFormElement);
		if (resultBusy) return;
		resultBusy = true; message = '';
		try {
			if (!(await flushPlan())) return;
			const result = await post(action, Object.fromEntries([...fields.entries()].filter((entry): entry is [string, string] => typeof entry[1] === 'string')));
			message = result.message ?? ''; templateId = result.templateId ?? ''; saveError = '';
		}
		catch (cause) { saveError = cause instanceof Error ? cause.message : 'The change could not be saved.'; }
		finally { resultBusy = false; }
	}
</script>

<svelte:head><title>{active ? 'Active workout' : 'Workout results'} · Workouts</title></svelte:head>
<header class="workout-heading"><div><h1>{active ? 'Your workout' : 'Workout results'}</h1><p class="session-date">Started {new Date(data.workout.startedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p><p>{completed} of {total} planned sets and activities complete</p></div><a href={active ? '/' : '/history'}>{active ? 'Workout home' : 'Back to history'}</a></header>
{#if active}<div class="save-status" role="status" aria-live="polite">{saving ? 'Saving plan…' : dirty ? 'Changes waiting to save' : 'All plan changes saved'}</div><p class="logging-hint">Targets save automatically. Complete each set or activity to record it; later result edits save when you leave the field.</p>{/if}
{#if saveError}<div class="error" role="alert"><p>{saveError}</p>{#if dirty}<button type="button" disabled={saving} onclick={() => void flushPlan()}>Retry saving plan</button>{/if}</div>{/if}
{#if message}<p class="message" role="status">{message} {#if templateId}<a href={`/templates/${templateId}`}>View template</a>{/if}</p>{/if}
{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
<noscript><p class="notice">Enable JavaScript to edit this workout and record results. Your saved session remains available when you return.</p></noscript>
<div class="workout-content" aria-busy={resultBusy}>
	{#if items.length}<div class="items">{#each items as item, index (item.key)}<WorkoutItemCard bind:item={items[index]} {index} count={items.length} editable={active && ready} busy={resultBusy} canAddSet={item.sets.length < 100 && totalSets < 1000}
		onChange={changed} onMove={(offset) => { items = move(items, index, offset); changed(); }} onRemove={() => removeItem(item.key)}
		onAddSet={() => { item.sets.push(newSet(item.trackingMode, undefined, item.sets.at(-1))); changed(); }}
		onMoveSet={(key, offset) => { item.sets = move(item.sets, item.sets.findIndex((set) => set.key === key), offset); changed(); }} onRemoveSet={(key) => removeSet(item, key)}
		onSetResult={(key, actual) => void recordSet(item.key, key, actual)} onSetUndo={(key) => void recordSet(item.key, key)}
		onActivityResult={(actual) => void recordActivity(item.key, actual)} onActivityUndo={() => void recordActivity(item.key)} />{/each}</div>{:else}<section class="empty"><h2>{active ? 'Build this workout as you go' : 'No exercises recorded'}</h2><p>{active ? 'Choose an exercise below. Targets are your plan; mark each set or activity complete when you have done it.' : 'This session was finished without any exercises.'}</p></section>{/if}
	{#if active}<section class="add-exercise" aria-labelledby="add-exercise-heading"><h2 id="add-exercise-heading">Add an exercise</h2>{#if data.exercises.length}<label for="exercise-choice">Exercise directory</label><div class="add-controls"><select id="exercise-choice" bind:value={selectedExercise} disabled={!ready || resultBusy}><option value="">Choose an exercise</option>{#each data.exercises as exercise (exercise.id)}<option value={exercise.id}>{exercise.name}</option>{/each}</select><button type="button" disabled={!ready || resultBusy || !selectedExercise || items.length >= 100} onclick={addExercise}>Add exercise</button></div>{:else}<p>Your exercise directory is empty. Create your first exercise to begin.</p>{/if}<a class="create-exercise" href={`/exercises/new?returnTo=${encodeURIComponent(`/${data.workout.id}`)}`}>Create exercise</a></section>{/if}
	<label class="workout-notes">Workout notes <span>optional</span><textarea rows="3" maxlength="10000" value={notes} disabled={!active || !ready || resultBusy} oninput={(event) => { notes = event.currentTarget.value; changed(); }} /></label>
	<section class="template-save"><h2>Save as a template</h2><p>Reuse this exercise order and its targets. Session results and notes stay here.</p><form method="POST" action="?/template" onsubmit={(event) => void submitAction(event, 'template')}><label for="snapshot-name">New template name</label><div class="template-controls"><input id="snapshot-name" name="name" bind:value={templateName} maxlength="200" required disabled={!ready || resultBusy} placeholder="For example, full body A" /><button type="submit" disabled={!ready || resultBusy}>Save as template</button></div></form></section>
	{#if active}<section class="finish"><h2>Finish this session</h2><p>{completed < total ? `${total - completed} planned sets or activities are still incomplete. They will stay incomplete in history.` : 'All planned work is complete.'}</p><form method="POST" action="?/finish" onsubmit={(event) => void submitAction(event, 'finish')}><button type="submit" disabled={resultBusy || saving}>Finish workout</button></form><details class="discard"><summary>Discard workout</summary><form method="POST" action="?/discard" onsubmit={(event) => void submitAction(event, 'discard')}><p>This removes the unfinished session from your workout history.</p><label class="confirmation"><input type="checkbox" name="confirm" value="yes" required /> Discard this workout</label><button type="submit" class="danger-button" disabled={resultBusy || saving}>Discard workout</button></form></details></section>{/if}
</div>

<style>
	.workout-heading { display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap; gap: var(--space-4); margin-bottom: var(--space-4); } h1 { margin: 0; font-size: clamp(1.7rem, 5vw, 2.1rem); } h2 { font-size: 1.2rem; margin: 0 0 var(--space-3); } p { color: var(--color-muted); line-height: 1.6; margin: var(--space-2) 0; } .session-date { font-size: var(--text-sm); } a { color: var(--color-accent); text-underline-offset: 3px; }
	.workout-content { max-width: 48rem; } .save-status { color: var(--color-muted); font-size: var(--text-sm); min-height: 1.5rem; margin-bottom: var(--space-4); } .error, .message, .notice { padding: var(--space-4); border-radius: var(--radius-md); margin: var(--space-4) 0; max-width: 48rem; } .error { color: var(--color-danger); background: var(--color-danger-soft); } .error p { color: inherit; } .message, .notice { background: var(--color-selected); }
	.logging-hint { font-size: var(--text-sm); max-width: 48rem; margin-bottom: var(--space-5); }
	.empty { padding: var(--space-6) 0; } .add-exercise, .template-save, .finish { padding: var(--space-6) 0; border-top: 1px solid var(--color-border); } label { display: grid; gap: var(--space-2); font-size: var(--text-sm); font-weight: 600; } input, select, textarea { width: 100%; min-width: 0; min-height: 44px; padding: .7rem .8rem; border: 1px solid var(--color-control-border); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text); font: inherit; font-size: 1rem; } textarea { resize: vertical; } textarea:disabled { color: var(--color-text); opacity: 1; background: transparent; } .add-controls, .template-controls { display: flex; gap: var(--space-2); flex-wrap: wrap; margin-top: var(--space-2); } .add-controls select, .template-controls input { flex: 1 1 15rem; } .create-exercise { display: inline-flex; align-items: center; min-height: 44px; margin-top: var(--space-2); } .workout-notes { margin: var(--space-4) 0 var(--space-6); } .workout-notes span { color: var(--color-muted); font-weight: 400; } .template-save form { margin-top: var(--space-4); }
	button { min-height: 44px; padding: .7rem 1rem; border: 1px solid transparent; border-radius: var(--radius-md); background: var(--color-accent); color: var(--color-on-accent); font: inherit; font-weight: 600; cursor: pointer; } button:disabled { opacity: .5; cursor: default; } .finish > form { margin-top: var(--space-4); } .discard { color: var(--color-danger); margin-top: var(--space-5); } summary { min-height: 44px; padding: var(--space-3) 0; cursor: pointer; } .discard form { display: grid; gap: var(--space-3); justify-items: start; } .confirmation { display: flex; align-items: center; gap: var(--space-2); } .confirmation input { width: 20px; min-height: 20px; } .danger-button { background: var(--color-danger); }
	:where(input, textarea, select, button, a, summary):focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
</style>
