<script lang="ts">
	import { enhance } from '$app/forms';
	type Image = { id: string; externalUrl: string | null; altText: string | null; caption: string | null; source: string | null; license: string | null; attribution: string | null };
	let { images, exerciseName, editable = false, collapsed = false }: { images: Image[]; exerciseName: string; editable?: boolean; collapsed?: boolean } = $props();
</script>

<details class="gallery" open={!collapsed}>
	<summary>{images.length ? `Exercise images (${images.length})` : 'Exercise images'}</summary>
	{#if images.length === 0}<p class="empty">No images added yet. Add a photo or diagram to show the movement.</p>{/if}
	<div class="image-list">
		{#each images as image, index (image.id)}
			<figure>
				<img src={image.externalUrl ?? `/api/workouts/images/${image.id}`} alt={image.altText ?? `${exerciseName}, image ${index + 1}`} loading="lazy" referrerpolicy="no-referrer" />
				<figcaption>
					{#if image.caption}<p>{image.caption}</p>{/if}
					{#if image.source}<p><strong>Source:</strong> {image.source}</p>{/if}
					{#if image.license}<p><strong>License:</strong> {image.license}</p>{/if}
					{#if image.attribution}<p><strong>Attribution:</strong> {image.attribution}</p>{/if}
				</figcaption>
				{#if editable}
					<div class="image-actions">
						<form method="POST" action="?/moveImage" use:enhance><input type="hidden" name="imageId" value={image.id} /><button name="direction" value="up" disabled={index === 0} aria-label={`Move image ${index + 1} earlier`}>Move earlier</button><button name="direction" value="down" disabled={index === images.length - 1} aria-label={`Move image ${index + 1} later`}>Move later</button></form>
					</div>
					<details class="edit-details"><summary>Edit image details</summary>
						<form method="POST" action="?/imageMetadata" use:enhance>
							<input type="hidden" name="imageId" value={image.id} />
							<label>Image description (alt text)<input name="altText" maxlength="500" value={image.altText ?? ''} /></label>
							<label>Caption<input name="caption" maxlength="2000" value={image.caption ?? ''} /></label>
							<label>Source<input name="source" maxlength="2000" value={image.source ?? ''} /></label>
							<label>License<input name="license" maxlength="2000" value={image.license ?? ''} /></label>
							<label>Attribution<input name="attribution" maxlength="2000" value={image.attribution ?? ''} /></label>
							<button type="submit">Save image details</button>
						</form>
					</details>
					<details class="remove"><summary>Remove image</summary><form method="POST" action="?/removeImage" use:enhance><input type="hidden" name="imageId" value={image.id} /><p>The image and its saved details will be removed. This cannot be undone.</p><label class="confirm"><input type="checkbox" name="confirm" value="yes" required /> Remove this image permanently</label><button type="submit">Remove image</button></form></details>
				{/if}
			</figure>
		{/each}
	</div>
</details>

<style>
	.gallery { border-top: 1px solid var(--color-border); } summary { padding: var(--space-4) 0; font-weight: 600; cursor: pointer; min-height: 44px; }
	.image-list { display: grid; gap: var(--space-6); grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); }
	figure { margin: 0; min-width: 0; padding-bottom: var(--space-5); border-bottom: 1px solid var(--color-border); }
	img { display: block; width: 100%; height: auto; max-height: 420px; object-fit: contain; background: var(--color-surface); border-radius: var(--radius-md); }
	figcaption { font-size: var(--text-sm); line-height: 1.6; color: var(--color-muted); overflow-wrap: anywhere; } p { margin: var(--space-2) 0; }
	.empty { color: var(--color-muted); line-height: 1.6; padding-bottom: var(--space-4); }
	form { display: grid; gap: var(--space-3); } label { display: grid; gap: var(--space-2); font-size: var(--text-sm); }
	input { min-height: 44px; width: 100%; padding: .65rem; border: 1px solid var(--color-control-border); border-radius: var(--radius-md); font: inherit; background: var(--color-surface); color: var(--color-text); }
	button { min-height: 44px; padding: .6rem .8rem; font: inherit; border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-surface); color: var(--color-accent); cursor: pointer; } button:disabled { color: var(--color-muted); opacity: .5; cursor: default; }
	.image-actions form { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-3); }
	.edit-details summary, .remove summary { font-size: var(--text-sm); font-weight: 400; } .remove { color: var(--color-danger); }
	.confirm { display: flex; gap: var(--space-2); align-items: center; } .confirm input { width: 20px; min-height: 20px; }
	:where(input, button, summary):focus-visible { outline: 2px solid var(--color-accent); outline-offset: 3px; }
</style>
