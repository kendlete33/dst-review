<script lang="ts">
 import { enhance } from '$app/forms';
 import { onMount } from 'svelte';
 import { renderMarkdown } from '$lib/render-markdown';
 import { dueDate, type ViewTask } from '$lib/task-views';
 import Icon from './Icon.svelte';
 let { task, projects, notes = [], onclose }: { task: ViewTask; projects: string[]; notes?: { id: string; title: string }[]; onclose: () => void } = $props();
 let dialog: HTMLDialogElement;
 // This component is keyed by task ID, so each editor starts with an independent draft.
 function initialDescription() { return task.description ?? ''; }
 let description = $state(initialDescription());
 let saving = $state(false);
 let error = $state('');
 onMount(() => {
  dialog.showModal();
  dialog.querySelector<HTMLTextAreaElement>('#edit-summary')?.focus({ preventScroll: true });
 });
</script>
<dialog bind:this={dialog} class="task-editor" aria-labelledby="task-editor-title" onclose={onclose}>
 <form method="POST" action="?/edit" use:enhance={() => {
  saving = true; error = '';
  return async ({ result, update }) => {
   saving = false;
   if (result.type === 'success') { await update(); dialog.close(); }
   else if (result.type === 'failure') error = String(result.data?.error ?? 'Check the task details and try again.');
   else if (result.type === 'error') error = 'Could not save your task. Your changes are still here; try again.';
   else await update();
  };
 }}>
  <div class="editor-heading"><div><h2 id="task-editor-title">Task details</h2><p>Make room for the next step.</p></div><button type="button" class="button button-quiet icon-button" aria-label="Close task editor" onclick={() => dialog.close()}><Icon name="close" /></button></div>
  {#if error}<p role="alert" class="notice notice-error">{error}</p>{/if}
  <input type="hidden" name="id" value={task.id} />
  <div class="field"><label for="edit-summary">Task</label><textarea id="edit-summary" name="summary" rows="2" maxlength="500" required value={task.summary}></textarea></div>
  <div class="field"><label for="edit-project">Project</label><input id="edit-project" name="project" list="project-options" value={task.project ?? ''} maxlength="100" placeholder="Inbox" /></div>
  <datalist id="project-options">{#each projects as project}<option value={project}></option>{/each}</datalist>
  <div class="editor-grid">
   <div class="field"><label for="edit-priority">Priority</label><select id="edit-priority" name="priority" value={task.priority}><option value="P0">P0 · Urgent</option><option value="P1">P1 · High</option><option value="P2">P2 · Normal</option><option value="P3">P3 · Low</option></select></div>
   <div class="field"><label for="edit-due">Due date</label><input id="edit-due" name="dueDate" type="date" value={task.dueAt ? dueDate(task.dueAt) : ''} /></div>
  </div>
  <div class="field"><label for="edit-tags">Tags</label><input id="edit-tags" name="tags" value={task.tags.join(', ')} placeholder="work, follow-up" /><small>Separate tags with commas or spaces.</small></div>
  <div class="field"><label for="edit-description">Description · Markdown</label><textarea id="edit-description" name="description" bind:value={description} rows="8" placeholder="Details, links, or code…"></textarea><small>A short note to yourself. Link a real note with <code>[[Note title]]</code>.</small></div>
  {#if description.trim()}<section class="description-preview" aria-label="Description preview"><h3>Preview</h3><div class="markdown-body">{@html renderMarkdown(description, notes)}</div></section>{/if}
  <div class="editor-actions"><button type="button" class="button" onclick={() => dialog.close()}>Cancel</button><button class="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></div>
 </form>
</dialog>
<style>
 .task-editor { position: fixed; inset: 0 0 0 auto; margin: 0; width: min(var(--editor-width), 100vw); height: 100dvh; max-height: 100dvh; max-width: 100vw; border: 0; padding: 0; background: var(--color-surface); color: var(--color-text); box-shadow: var(--shadow-panel); }
 .task-editor::backdrop { background: var(--color-backdrop); }
 form { display: grid; align-content: start; gap: var(--space-5); padding: var(--space-6); min-height: 100%; }
 .editor-heading { display: flex; justify-content: space-between; align-items: start; gap: var(--space-3); padding-bottom: var(--space-4); border-bottom: 1px solid var(--color-border); }
 .editor-heading h2 { margin: 0 0 var(--space-1); font-size: 22px; }
 .editor-heading p { color: var(--color-muted); font-size: var(--text-sm); margin: 0; }
 .editor-grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-4); }
 .editor-actions { display: flex; justify-content: flex-end; gap: var(--space-2); position: sticky; bottom: calc(-1 * var(--space-6)); margin: 0 calc(-1 * var(--space-6)) calc(-1 * var(--space-6)); padding: var(--space-4) var(--space-6); border-top: 1px solid var(--color-border); background: var(--color-surface); }
 .description-preview { padding: var(--space-4); background: var(--color-canvas); border-radius: var(--radius-md); min-width: 0; }
 .description-preview h3 { font-size: var(--text-xs); color: var(--color-muted); }
 @media (max-width: 760px) { .task-editor { width: 100vw; } }
 @media (max-width: 380px) { .editor-grid { grid-template-columns: 1fr; } }
</style>
