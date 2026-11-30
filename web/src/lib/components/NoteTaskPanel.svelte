<script lang="ts">
 /**
  * The tasks that came out of a note, shown beneath the editor rather than inside the document.
  *
  * Deliberately outside the ProseMirror doc: a custom node would be invisible to `extractPlainText`
  * (so the note could not be found by searching for its tasks), would need a node spec the basic
  * extension does not have, and would mark the tab dirty every time a task changed.
  */
 import { parseQuickTask } from '$lib/task-input';
 import { dateLabel, localDate, type ViewTask } from '$lib/task-views';
 import { linkedTasksForNote } from '$lib/task-note-link';
 import Icon from './Icon.svelte';

 type LinkedTask = ViewTask & { noteId?: string | null };
 let { noteId, project, tasks = [], pendingIds = [], oncreate, ontoggle }: {
  noteId: string | null;
  project: string | null;
  tasks?: LinkedTask[];
  pendingIds?: string[];
  oncreate: (quick: string) => void;
  ontoggle: (id: string, completed: boolean) => void;
 } = $props();

 let quick = $state('');
 let today = $state(localDate());
 let linked = $derived(linkedTasksForNote(tasks, noteId, { today }));
 let preview = $derived(parseQuickTask(quick, today, { project: project ?? '' }));
 let showCompleted = $state(false);

 function submit(event: SubmitEvent) {
  event.preventDefault();
  if (!quick.trim() || preview.error || !preview.summary) return;
  today = localDate();
  oncreate(quick);
  quick = '';
 }
</script>

<section class="note-tasks" aria-label="Tasks from this note">
 <header>
  <h2><Icon name="tasks" size={14} />Tasks</h2>
  <span class="note-tasks-count">{linked.open.length} open{#if linked.completed.length} · {linked.completed.length} done{/if}</span>
 </header>

 {#if noteId}
  <ul>
   {#each linked.open as task (task.id)}
    <li class:pending={pendingIds.includes(task.id)}>
     <button class="note-task-check" type="button" aria-label={`Complete ${task.summary}`} onclick={() => ontoggle(task.id, true)}></button>
     <span class="note-task-summary">{task.summary}</span>
     <span class="note-task-meta">{#if task.priority !== 'P2'}<span class="note-task-priority" class:urgent={task.priority === 'P0'}>{task.priority}</span>{/if}{#if task.dueAt}<span>{dateLabel(String(task.dueAt).slice(0, 10))}</span>{/if}</span>
    </li>
   {:else}
    <li class="note-tasks-empty">Nothing yet. Capture the work this note created below.</li>
   {/each}
  </ul>

  {#if linked.completed.length}
   <button class="note-tasks-toggle" type="button" aria-expanded={showCompleted} onclick={() => showCompleted = !showCompleted}>
    <Icon name="chevron" size={13} />{showCompleted ? 'Hide' : 'Show'} {linked.completed.length} completed
   </button>
   {#if showCompleted}
    <ul class="note-tasks-done">
     {#each linked.completed as task (task.id)}
      <li class:pending={pendingIds.includes(task.id)}>
       <button class="note-task-check is-complete" type="button" aria-label={`Reopen ${task.summary}`} onclick={() => ontoggle(task.id, false)}><Icon name="check" size={12} /></button>
       <span class="note-task-summary">{task.summary}</span>
      </li>
     {/each}
    </ul>
   {/if}
  {/if}

  <form class="note-task-capture" onsubmit={submit}>
   <Icon name="plus" size={16} />
   <label class="sr-only" for="note-task-quick">Add a task to this note</label>
   <input id="note-task-quick" bind:value={quick} maxlength="700" placeholder="What came out of this?" />
   <button class="button button-primary" disabled={!quick.trim() || !!preview.error || !preview.summary}>Add</button>
  </form>
  {#if quick.trim()}
   <p class="note-task-hint">{#if preview.error}<span class="attention">{preview.error}</span>{:else}{preview.project ? `@${preview.project}` : 'Inbox'} · {preview.priority}{preview.dueDate ? ` · ${dateLabel(preview.dueDate)}` : ''}{#each preview.tags as tag} <span>#{tag}</span>{/each}{/if}</p>
  {/if}
 {:else}
  <p class="note-tasks-empty">Save this note before adding tasks to it.</p>
 {/if}
</section>

<style>
 .note-tasks { display: grid; gap: var(--space-2); margin-top: var(--space-6); padding-top: var(--space-4); border-top: 1px solid var(--color-border); }
 .note-tasks header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
 .note-tasks h2 { display: flex; align-items: center; gap: var(--space-2); margin: 0; color: var(--color-muted); font-size: var(--text-xs); font-weight: 650; letter-spacing: .06em; text-transform: uppercase; }
 .note-tasks-count { color: var(--color-muted); font-size: var(--text-xs); font-variant-numeric: tabular-nums; }
 .note-tasks ul { display: grid; gap: 1px; margin: 0; padding: 0; list-style: none; }
 .note-tasks li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--space-2); min-height: 32px; padding: 2px var(--space-2); border-radius: var(--radius-sm); font-size: var(--text-sm); }
 .note-tasks li:hover { background: var(--color-surface-hover); }
 .note-tasks li.pending { opacity: .55; }
 .note-tasks-empty { display: block; padding: var(--space-2); color: var(--color-muted); font-size: var(--text-sm); }
 .note-task-check { width: 16px; height: 16px; padding: 0; display: grid; place-items: center; border: 1.5px solid var(--color-control-border); border-radius: 4px; background: var(--color-surface); color: var(--color-on-accent); }
 .note-task-check:hover { border-color: var(--color-accent); }
 .note-task-check.is-complete { border-color: var(--color-accent); background: var(--color-accent); }
 .note-task-summary { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
 .note-tasks-done .note-task-summary { color: var(--color-muted); text-decoration: line-through; }
 .note-task-meta { display: flex; gap: var(--space-2); color: var(--color-muted); font-size: var(--text-xs); white-space: nowrap; }
 .note-task-priority { font-weight: 650; }
 .note-task-priority.urgent { color: var(--color-danger); }
 .note-tasks-toggle { display: flex; align-items: center; gap: var(--space-1); padding: var(--space-1) var(--space-2); border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--color-muted); font-size: var(--text-xs); }
 .note-tasks-toggle:hover { color: var(--color-text); background: var(--color-surface-hover); }
 .note-tasks-toggle[aria-expanded="true"] :global(svg) { transform: rotate(90deg); }
 .note-task-capture { display: flex; align-items: center; gap: var(--space-2); margin-top: var(--space-1); padding: var(--space-1) var(--space-2); border: 1px solid var(--color-control-border); border-radius: var(--radius-md); background: var(--color-surface); }
 .note-task-capture:focus-within { outline: 2px solid var(--color-accent); outline-offset: 2px; }
 .note-task-capture > :global(svg) { flex: none; color: var(--color-accent); }
 .note-task-capture input { flex: 1; min-width: 0; padding: var(--space-2) 0; border: 0; background: transparent; outline: 0; font-size: var(--text-sm); }
 .note-task-capture .button { flex: none; min-height: 30px; }
 .note-task-hint { margin: 0; padding: 0 var(--space-2); color: var(--color-muted); font-size: var(--text-xs); }
 .attention { color: var(--color-danger); }
</style>
