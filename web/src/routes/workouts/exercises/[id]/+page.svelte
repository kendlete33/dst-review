<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import ExerciseForm from '$lib/components/workouts/ExerciseForm.svelte';
	import ExerciseGallery from '$lib/components/workouts/ExerciseGallery.svelte';
	import type { PageData, ActionData } from './$types';
	let { data, form }: { data: PageData; form: ActionData } = $props();
	let uploading = $state(false);
	let uploadMessage = $state('');
	let uploadFailed = $state(false);
	const modes: Record<string, string> = { sets_reps_weight: 'Sets, reps & weight', timed_sets: 'Timed sets', distance: 'Distance', distance_duration: 'Distance & time' };
	async function upload(event: SubmitEvent) {
		event.preventDefault();
		const element = event.currentTarget as HTMLFormElement;
		const body = new FormData(element);
		const file = body.get('file');
		uploadMessage = ''; uploadFailed = false;
		if (!(file instanceof File) || !file.size || file.size > 3 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
			uploadMessage = 'Choose a JPEG, PNG or WebP image smaller than 3 MB.'; uploadFailed = true; return;
		}
		uploading = true;
		try {
			const response = await fetch('/api/workouts/images', { method: 'POST', body });
			const result = await response.json();
			if (!response.ok) throw new Error(result.message ?? 'The image could not be uploaded.');
			await invalidateAll(); element.reset(); uploadMessage = 'Image added.';
		} catch (cause) { uploadFailed = true; uploadMessage = cause instanceof Error ? cause.message : 'The image could not be uploaded. Try again.'; }
		finally { uploading = false; }
	}
</script>
<svelte:head><title>{data.exercise.name} · Exercises</title></svelte:head>
<a class="back" href="/exercises">← Exercise directory</a>
<header><h1>{data.exercise.name}</h1><p>{modes[data.exercise.trackingMode]}{data.exercise.equipment.length ? ` · ${data.exercise.equipment.join(', ')}` : ''}</p></header>
{#if data.created}<p class="notice" role="status">Exercise created. You can add movement images below.</p>{/if}
{#if data.exercise.archivedAt}<p class="notice">This exercise is archived. Past workouts and templates still keep their saved details.</p><form method="POST" action="?/restore" use:enhance><button type="submit">Restore exercise</button></form>{/if}
{#if form?.message}<p class="notice" role="status">{form.message}</p>{/if}
{#if data.exercise.instructions}<p class="instructions">{data.exercise.instructions}</p>{/if}
{#if data.exercise.cues.length}<ul class="cues">{#each data.exercise.cues as cue}<li>{cue}</li>{/each}</ul>{/if}
<ExerciseGallery images={data.exercise.images} exerciseName={data.exercise.name} editable />
<section class="add-images" aria-labelledby="add-images-title">
	<h2 id="add-images-title">Add an image</h2>
	<p class="hint">Keep the starting position and key steps together in your gallery. Add up to 20 images.</p>
	{#if data.exercise.images.length >= 20}<p>Remove an image before adding another.</p>{:else}
		<details><summary>Upload a photo or diagram</summary>
			<form onsubmit={upload} enctype="multipart/form-data" class="image-form">
				<input type="hidden" name="exerciseId" value={data.exercise.id} />
				<label>Image file<input name="file" type="file" accept="image/jpeg,image/png,image/webp" required disabled={uploading} /></label>
				<p class="hint">JPEG, PNG or WebP, up to 3 MB. Images are resized for your library and location metadata is removed.</p>
				{@render imageFields()}
				<button type="submit" disabled={uploading}>{uploading ? 'Uploading image…' : 'Upload image'}</button>
			</form>
			<noscript><p>Enable JavaScript to upload a file, or add an image URL below.</p></noscript>
			{#if uploadMessage}<p class:error={uploadFailed} role={uploadFailed ? 'alert' : 'status'}>{uploadMessage}</p>{/if}
		</details>
		<details><summary>Add an image URL</summary>
			<form method="POST" action="?/addImage" use:enhance class="image-form">
				<label>HTTPS image URL<input name="externalUrl" type="url" required maxlength="2048" placeholder="https://…" /></label>
				<p class="hint">Use an image you have permission to use, and keep its source and license details. Linked images load from the external website.</p>
				{@render imageFields()}
				<button type="submit">Add image link</button>
			</form>
		</details>
	{/if}
</section>
<details class="edit-exercise" open={Boolean(form && 'fieldErrors' in form)}><summary>Edit exercise details and defaults</summary><ExerciseForm values={form && 'values' in form ? form.values : data.exercise} fieldErrors={form && 'fieldErrors' in form ? form.fieldErrors : {}} action="?/save" /></details>
{#if !data.exercise.archivedAt}<details class="archive"><summary>Archive exercise</summary><p class="hint">Hide this exercise from new workouts. Its saved history and images are kept, and you can restore it from the directory.</p><form method="POST" action="?/archive" use:enhance><button type="submit">Archive exercise</button></form></details>{/if}

{#snippet imageFields()}
	<label>Image description (alt text)<input name="altText" maxlength="500" placeholder="Describe the movement or position shown" /></label>
	<label>Caption<input name="caption" maxlength="2000" /></label>
	<label>Source<input name="source" maxlength="2000" placeholder="Original creator or source page" /></label>
	<label>License<input name="license" maxlength="2000" placeholder="For example: original image, CC BY 4.0" /></label>
	<label>Attribution<input name="attribution" maxlength="2000" /></label>
{/snippet}

<style>
	.back { color: var(--color-accent); text-underline-offset: 3px; display: inline-block; padding: .5rem 0; } header { margin: var(--space-5) 0 var(--space-6); } h1 { margin: 0 0 var(--space-2); font-size: clamp(1.6rem, 5vw, 2rem); overflow-wrap: anywhere; } header p, .hint { color: var(--color-muted); line-height: 1.6; } h2 { font-size: var(--text-lg); margin: 0 0 var(--space-2); }
	.notice { padding: var(--space-4); background: var(--color-selected); border-radius: var(--radius-md); line-height: 1.6; }
	.instructions { white-space: pre-wrap; line-height: 1.7; max-width: 65ch; } .cues { padding-left: var(--space-5); line-height: 1.7; margin-bottom: var(--space-6); }
	.add-images { margin-top: var(--space-6); padding-bottom: var(--space-5); } summary { min-height: 44px; padding: var(--space-4) 0; cursor: pointer; font-weight: 600; } .add-images summary { font-weight: 400; }
	.edit-exercise, .archive { border-top: 1px solid var(--color-border); padding: var(--space-2) 0 var(--space-5); }
	.image-form { display: grid; gap: var(--space-3); max-width: 42rem; } .image-form label { display: grid; gap: var(--space-2); font-size: var(--text-sm); font-weight: 600; }
	input { min-height: 44px; min-width: 0; width: 100%; padding: .7rem; background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-control-border); border-radius: var(--radius-md); font: inherit; font-size: 1rem; }
	button { min-height: 44px; padding: .7rem 1rem; width: fit-content; background: var(--color-accent); color: var(--color-on-accent); border: 0; border-radius: var(--radius-md); font: inherit; font-weight: 600; cursor: pointer; } button:disabled { opacity: .6; cursor: wait; } .error { color: var(--color-danger); }
	:where(input, button, a, summary):focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
</style>
