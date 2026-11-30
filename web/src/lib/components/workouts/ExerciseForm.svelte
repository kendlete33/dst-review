<script lang="ts">
	import { enhance } from '$app/forms';
	let { values = {}, fieldErrors = {}, action = '', returnTo = null, submitLabel = 'Save exercise' }: {
		values?: Record<string, unknown>; fieldErrors?: Record<string, string[] | undefined>; action?: string; returnTo?: string | null; submitLabel?: string;
	} = $props();
	let mode = $state(String(values.trackingMode ?? 'sets_reps_weight'));
	let pending = $state(false);
	const value = (key: string) => values[key] == null ? '' : String(values[key]);
	const list = (key: string) => Array.isArray(values[key]) ? (values[key] as string[]).join(', ') : value(key);
</script>

<form method="POST" {action} use:enhance={() => { pending = true; return async ({ update }) => { await update({ reset: false }); pending = false; }; }} class="exercise-form">
	{#if returnTo}<input type="hidden" name="returnTo" value={returnTo} />{/if}
	<label for="exercise-name">Exercise name <span aria-hidden="true">*</span></label>
	<input id="exercise-name" name="name" value={value('name')} required maxlength="200" autocomplete="off" aria-invalid={Boolean(fieldErrors.name?.length)} aria-describedby={fieldErrors.name?.length ? 'name-error' : undefined} />
	{#if fieldErrors.name?.length}<p class="field-error" id="name-error">{fieldErrors.name[0]}</p>{/if}
	<label for="exercise-mode">How do you track this exercise?</label>
	<select id="exercise-mode" name="trackingMode" bind:value={mode}>
		<option value="sets_reps_weight">Sets, reps & weight</option><option value="timed_sets">Timed sets</option><option value="distance">Distance</option><option value="distance_duration">Distance & time</option>
	</select>
	<p class="hint">{mode === 'timed_sets' ? 'Each hold has its own duration and completion state.' : mode === 'distance_duration' ? 'Record one total distance and elapsed time, for example on the rower.' : mode === 'distance' ? 'Record one total distance.' : 'Record reps and optional weight for each set.'}</p>
	<fieldset>
		<legend>Default targets <span class="optional">optional</span></legend>
		<p class="hint">Leave these blank when the target changes between workouts.</p>
		<div class="targets">
			{#if mode === 'sets_reps_weight' || mode === 'timed_sets'}<label>Sets<input name="defaultSetCount" type="number" min="0" max="100" step="1" value={value('defaultSetCount')} /></label>{/if}
			{#if mode === 'sets_reps_weight'}<label>Reps<input name="defaultReps" type="number" min="0" max="100000" step="1" value={value('defaultReps')} /></label><label>Weight (kg)<input name="defaultWeight" type="number" min="0" max="100000" step="any" value={value('defaultWeight')} /></label>{/if}
			{#if mode === 'timed_sets' || mode === 'distance_duration'}<label>{mode === 'timed_sets' ? 'Time per set (seconds)' : 'Time (seconds)'}<input name="defaultDurationSeconds" type="number" min="0" max="31536000" step="1" value={value('defaultDurationSeconds')} /></label>{/if}
			{#if mode === 'distance' || mode === 'distance_duration'}<label>Distance (metres)<input name="defaultDistance" type="number" min="0" max="1000000000" step="any" value={value('defaultDistance')} /></label>{/if}
		</div>
		{#each ['defaultSetCount', 'defaultReps', 'defaultWeight', 'defaultDurationSeconds', 'defaultDistance'] as key}{#if fieldErrors[key]?.length}<p class="field-error">{fieldErrors[key]?.[0]}</p>{/if}{/each}
	</fieldset>
	<label for="exercise-instructions">Instructions <span class="optional">optional</span></label>
	<textarea id="exercise-instructions" name="instructions" rows="5" maxlength="10000" value={value('instructions')} placeholder="Describe the movement, starting position and finish." />
	<details>
		<summary>More exercise details</summary>
		<div class="more-fields">
			<label>Other names<input name="aliases" value={list('aliases')} placeholder="Separate with commas" /></label>
			<label>Form cues<textarea name="cues" rows="3" value={list('cues')} placeholder="Separate cues with commas or new lines" /></label>
			<label>Equipment<input name="equipment" value={list('equipment')} placeholder="Separate with commas" /></label>
			<label>Category<input name="category" maxlength="100" value={value('category')} /></label>
			<label>Tags<input name="tags" value={list('tags')} placeholder="Separate with commas" /></label>
			<label>Notes<textarea name="notes" rows="3" maxlength="10000" value={value('notes')} /></label>
		</div>
	</details>
	{#each Object.entries(fieldErrors).filter(([key]) => !['name', 'defaultSetCount', 'defaultReps', 'defaultWeight', 'defaultDurationSeconds', 'defaultDistance'].includes(key)) as [key, errors]}{#if errors?.length}<p class="field-error">{key}: {errors[0]}</p>{/if}{/each}
	<div class="form-actions"><button type="submit" disabled={pending}>{pending ? 'Saving…' : submitLabel}</button><a href={returnTo ?? '/exercises'}>Cancel</a></div>
</form>

<style>
	.exercise-form { display: grid; gap: var(--space-2); max-width: 42rem; }
	label, legend { font-weight: 600; line-height: 1.5; } label:not(:first-child) { margin-top: var(--space-3); }
	input, select, textarea { width: 100%; min-height: 44px; padding: .7rem .8rem; border: 1px solid var(--color-control-border); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-text); font: inherit; font-size: 1rem; }
	textarea { resize: vertical; } .optional, .hint { font-size: var(--text-sm); color: var(--color-muted); font-weight: 400; } .optional { margin-left: .3rem; }
	.hint { margin: 0 0 var(--space-2); line-height: 1.6; }
	fieldset { padding: var(--space-4) 0; border: 0; border-bottom: 1px solid var(--color-border); margin: var(--space-4) 0; min-width: 0; }
	.targets { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: var(--space-3); } .targets label { margin: 0; } .targets input { margin-top: var(--space-2); }
	summary { cursor: pointer; padding: var(--space-4) 0; font-weight: 600; } .more-fields { display: grid; gap: var(--space-2); }
	.form-actions { display: flex; align-items: center; gap: var(--space-5); margin-top: var(--space-6); flex-wrap: wrap; }
	button { min-height: 44px; padding: .7rem 1rem; border: 0; border-radius: var(--radius-md); color: var(--color-on-accent); background: var(--color-accent); font: inherit; font-weight: 600; cursor: pointer; } button:disabled { opacity: .6; cursor: wait; }
	a { color: var(--color-accent); text-underline-offset: 3px; } .field-error { color: var(--color-danger); font-size: var(--text-sm); margin: .2rem 0; }
	:where(input, select, textarea, button, summary, a):focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
</style>
