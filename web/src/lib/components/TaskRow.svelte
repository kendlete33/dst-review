<script lang="ts">
 import { enhance } from '$app/forms';
 import { fly } from 'svelte/transition';
 import type { ViewTask } from '$lib/task-views';
 import { dateLabel, dueDate, addDays, projectAccent, urgencyDisplay } from '$lib/task-views';
 import { parseTaskTitle } from '$lib/task-title';
 import Icon from './Icon.svelte';
 let { task, today, now, projectColors = {}, showProject = false, pendingCompletion = false, pendingDue = false, pendingPriority = false, flash = false, onoptimisticcomplete, oncompletiondone, onoptimisticdue, onduedone, onoptimisticpriority, onprioritydone, onopen, onerror }: {
  task: ViewTask; today: string; now: Date; projectColors?: Record<string, string>; showProject?: boolean; pendingCompletion?: boolean; pendingDue?: boolean; pendingPriority?: boolean; flash?: boolean;
  onoptimisticcomplete: (id: string) => void; oncompletiondone: (id: string, succeeded: boolean) => void;
  onoptimisticdue: (id: string, dueDate: string) => void; onduedone: (id: string, dueDate: string, succeeded: boolean) => void;
  onoptimisticpriority: (id: string, priority: string) => void; onprioritydone: (id: string, priority: string, succeeded: boolean) => void;
  onopen: (task: ViewTask) => void; onerror: (error: string) => void;
 } = $props();
 let pending = $state(false);
 let isOptimistic = $derived(task.id.startsWith('optimistic-'));
 const priorities: Record<string, string> = { P0: 'Urgent', P1: 'High', P2: 'Normal', P3: 'Low' };
 const priorityOptions = ['P0', 'P1', 'P2', 'P3'] as const;
 let date = $derived(task.dueAt ? dueDate(task.dueAt) : '');
 let tomorrow = $derived(addDays(today, 1));
 let overdue = $derived(!task.completed && !!date && date < today);
 let dateText = $derived(!date ? 'No date' : date === today ? 'Today' : date === tomorrow ? 'Tomorrow' : dateLabel(date, date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }));
 let urgency = $derived(urgencyDisplay(task, now).toFixed(1));
 let titleParts = $derived(parseTaskTitle(task.summary));
 let firstEditableIndex = $derived(titleParts.findIndex((part) => part.type !== 'link'));
</script>
<li id={`task-${task.id}`} class="task-row" class:flash class:completed={task.completed} class:in-progress={!!task.startedAt} class:pending={pendingCompletion || isOptimistic} style={`--project-accent: ${projectAccent(task.project, projectColors) ?? 'transparent'}`} out:fly={{ y: -5, duration: 220 }} aria-busy={pending || pendingCompletion || pendingDue || pendingPriority || isOptimistic}>
 <form method="POST" action="?/toggle" use:enhance={() => {
  const completing = !task.completed;
  let succeeded = false;
  pending = true;
  onerror('');
  if (completing) onoptimisticcomplete(task.id);
  return async ({ result, update }) => {
   try {
    if (result.type === 'failure') onerror(String(result.data?.error ?? 'Could not update the task. Try again.'));
    else if (result.type === 'error') onerror('Could not update the task. Try again.');
    else { await update(); succeeded = true; }
   } catch {
    onerror('Could not confirm the task update. Refresh the list before trying again.');
   } finally {
    if (completing) oncompletiondone(task.id, succeeded);
    pending = false;
   }
  };
 }}>
  <input type="hidden" name="id" value={task.id} /><input type="hidden" name="completed" value={String(!task.completed)} />
  <button class="complete-task" class:is-complete={task.completed} disabled={pending || pendingCompletion || isOptimistic} aria-label={`${task.completed ? 'Reopen' : 'Complete'} ${task.summary}`}><span>{#if task.completed}<Icon name="check" size={13} />{/if}</span></button>
 </form>
 <div class="task-open">
  <span class="task-title">{#each titleParts as part, index}
   {#if part.type === 'link'}<span class="task-title-link"><a href={part.href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${part.text} in a new tab`} title={part.href}><span class="task-title-link-text">{part.text}</span><Icon name="popout" size={12} /></a></span>
   {:else}<button type="button" class="task-title-fragment" tabindex={index === firstEditableIndex ? 0 : -1} disabled={pendingCompletion || isOptimistic} onclick={() => onopen(task)} aria-label={`Edit ${task.summary}`}>{#if part.type === 'code'}<code class="task-title-code">{part.text}</code>{:else}{part.text}{/if}</button>{/if}
  {/each}{#if task.startedAt}<span class="in-progress-label">In progress</span>{/if}</span>
  <button type="button" class="task-meta" tabindex={firstEditableIndex === -1 ? 0 : -1} disabled={pendingCompletion || isOptimistic} onclick={() => onopen(task)} aria-label={`Edit ${task.summary}`}>{#if isOptimistic}<span>Adding…</span>{/if}{#each task.tags as tag}<span>#{tag}</span>{/each}<span class="mobile-project">{task.project || 'Inbox'}</span><span class="mobile-due" class:overdue>{dateText}</span><span class="mobile-priority" class:urgent={task.priority === 'P0'} class:high={task.priority === 'P1'}>{task.priority}</span>{#if task.description}<span class="description-indicator"><Icon name="notes" size={13} /> Details</span>{/if}</button>
 </div>
 <div class="task-fields" class:show-project={showProject}>
  {#if !task.completed}<form class="progress-action" method="POST" action="?/setInProgress" use:enhance={({ formData }) => {
   const inProgress = String(formData.get('inProgress')) === 'true';
   pending = true;
   onerror('');
   return async ({ result, update }) => {
    try {
     if (result.type === 'success') await update();
     else onerror(result.type === 'failure' ? String(result.data?.error ?? 'Could not update the task.') : 'Could not update the task. Try again.');
    } catch { onerror('Could not confirm the task update. Refresh the list before trying again.'); }
    finally { pending = false; }
   };
  }}>
   <input type="hidden" name="id" value={task.id} />
   <input type="hidden" name="inProgress" value={String(!task.startedAt)} />
   <button type="submit" class="progress-button" class:active={!!task.startedAt} disabled={pending || pendingCompletion || pendingDue || pendingPriority || isOptimistic} aria-label={`${task.startedAt ? 'Pause' : 'Start'} ${task.summary}`} title={task.startedAt ? 'Pause task' : 'Start task'}><Icon name={task.startedAt ? 'pause' : 'play'} size={15} /></button>
  </form>{/if}
  {#if task.noteTitle}<a class="note-link" href={`/notes?note=${encodeURIComponent(task.noteId ?? '')}`} title={`From the note “${task.noteTitle}”`}><Icon name="notes" size={13} /><span>{task.noteTitle}</span></a>{/if}
  <span class="urgency-score" aria-label={`Urgency score ${urgency}`} title="Higher urgency scores should be handled sooner">{urgency}</span>
  {#if showProject}<span class="task-project" title={task.project || 'Inbox'}>{task.project || 'Inbox'}</span>{/if}
  <div class="task-date-cell">
   <span class="task-date" class:overdue class:due-today={date === today} class:due-tomorrow={date === tomorrow} title={date}>{#if overdue}<span class="sr-only">Overdue: </span>{/if}{dateText}</span>
   {#if !task.completed}<form class="due-actions" method="POST" action="?/setDue" use:enhance={({ formData }) => {
    const requestedDate = String(formData.get('dueDate') ?? '');
    onoptimisticdue(task.id, requestedDate);
    onerror('');
    return async ({ result, update }) => {
     const succeeded = result.type === 'success';
     // Refresh first: the override is only safe to drop once the server's date has arrived.
     if (succeeded) await update();
     onduedone(task.id, requestedDate, succeeded);
     if (!succeeded) {
      const reason = result.type === 'failure' ? String(result.data?.error ?? 'Could not change the due date.') : 'Could not change the due date. Try again.';
      onerror(`Could not change the due date for “${task.summary}”. ${reason}`);
     }
    };
   }}>
    <input type="hidden" name="id" value={task.id} />
    <button type="submit" name="dueDate" value={today} disabled={pendingDue} onclick={(event) => { if (date === today) event.preventDefault(); }} aria-label={`Set ${task.summary} due today`}>Tod</button>
    <button type="submit" name="dueDate" value={tomorrow} disabled={pendingDue} onclick={(event) => { if (date === tomorrow) event.preventDefault(); }} aria-label={`Set ${task.summary} due tomorrow`}>Tom</button>
    <button type="submit" name="dueDate" value="none" disabled={pendingDue} onclick={(event) => { if (!date) event.preventDefault(); }} aria-label={`Remove the due date from ${task.summary}`}>None</button>
   </form>{/if}
  </div>
  <div class="task-priority-cell">
   <span class="task-priority" class:urgent={task.priority === 'P0'} class:high={task.priority === 'P1'}><span>{task.priority}</span> {priorities[task.priority] ?? task.priority}</span>
   {#if !task.completed}<form class="priority-actions" method="POST" action="?/setPriority" use:enhance={({ formData }) => {
    const requestedPriority = String(formData.get('priority') ?? '');
    onoptimisticpriority(task.id, requestedPriority);
    onerror('');
    return async ({ result, update }) => {
     const succeeded = result.type === 'success';
     if (succeeded) await update();
     onprioritydone(task.id, requestedPriority, succeeded);
     if (!succeeded) {
      const reason = result.type === 'failure' ? String(result.data?.error ?? 'Could not change the priority.') : 'Could not change the priority. Try again.';
      onerror(`Could not change the priority for “${task.summary}”. ${reason}`);
     }
    };
   }}>
    <input type="hidden" name="id" value={task.id} />
    {#each priorityOptions as priority}<button type="submit" name="priority" value={priority} class:urgent={priority === 'P0'} class:high={priority === 'P1'} disabled={pendingPriority} onclick={(event) => { if (task.priority === priority) event.preventDefault(); }} aria-label={`Set ${task.summary} to ${priority} ${priorities[priority]}`}>{priority.slice(1)}</button>{/each}
   </form>{/if}
  </div>
 </div>
</li>
<style>
 .task-row { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; align-items: center; gap: var(--space-3); min-height: 56px; padding: var(--space-1) var(--space-4) var(--space-1) var(--space-2); border-top: 1px solid var(--color-border); border-left: 3px solid var(--project-accent); background: var(--color-surface); }
 .task-row:hover, .task-row:focus-within { position: relative; z-index: 1; background: var(--color-surface-hover); }
 .task-row.in-progress { background: var(--color-selected); }
 .task-row.in-progress:hover, .task-row.in-progress:focus-within { background: color-mix(in srgb, var(--color-selected) 72%, var(--color-surface-hover)); }
 /* Marks the row the sidebar just jumped to. An animation rather than a transition, so hover stays snappy. */
 .task-row.flash { animation: task-flash 1500ms ease-out; }
 @keyframes task-flash { 0%, 30% { background: var(--color-selected); box-shadow: inset 2px 0 0 var(--color-accent); } 100% { background: var(--color-surface); box-shadow: none; } }
 form { display: flex; }
 .complete-task { display: grid; place-items: center; width: 40px; height: 40px; background: transparent; border: 0; border-radius: var(--radius-sm); color: var(--color-accent); }
 .complete-task > span { display: grid; place-items: center; width: 18px; height: 18px; border: 1.5px solid var(--color-control-border); border-radius: 50%; }
 .complete-task:hover > span { border-color: var(--color-accent); background: var(--color-selected); }
 .is-complete > span { background: var(--color-accent); border-color: var(--color-accent); color: var(--color-on-accent); }
 .task-open { display: grid; gap: var(--space-1); min-width: 0; min-height: 40px; align-content: center; padding: var(--space-2) 0; color: var(--color-text); }
 .task-title { min-width: 0; overflow-wrap: anywhere; white-space: pre-wrap; font-weight: 500; }
 .task-title-fragment, .task-meta { padding: 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; }
 .task-title-fragment { white-space: pre-wrap; overflow-wrap: anywhere; }
 .task-title-link { display: inline-flex; align-items: center; gap: 2px; }
 .task-title-link a { display: inline-flex; align-items: center; gap: 2px; color: var(--color-markdown-link); text-decoration: none; }
 .task-title-link-text { text-decoration: underline; text-underline-offset: 2px; }
 .task-title-link a:is(:hover, :focus-visible) { color: var(--color-accent-hover); }
 .in-progress-label { display: inline-block; flex: none; margin-left: var(--space-2); padding: 2px 6px; border-radius: var(--radius-sm); background: var(--color-accent); color: var(--color-on-accent); font-size: 10px; font-weight: 700; line-height: 1.4; vertical-align: middle; }
 .task-title-code { padding: 1px 4px; border-radius: 3px; background: var(--color-surface-hover); color: var(--color-accent-hover); font: 0.9em var(--font-mono); }
 .task-meta { display: flex; flex-wrap: wrap; gap: var(--space-2); color: var(--color-muted); font-size: var(--text-xs); overflow-wrap: anywhere; }
 .task-fields { display: grid; grid-template-columns: 28px 68px 115px 95px; align-items: center; gap: var(--space-3); }
 .task-fields.show-project { grid-template-columns: 28px 68px 140px 115px 95px; }
 .progress-action { display: flex; }
 .progress-button { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--color-muted); }
 .progress-button:hover, .progress-button.active { color: var(--color-accent-hover); background: var(--color-selected); }
 .urgency-score { font-size: var(--text-sm); font-variant-numeric: tabular-nums; color: var(--color-accent-hover); font-weight: 700; }
 .note-link { display: inline-flex; align-items: center; gap: var(--space-1); min-width: 0; max-width: 160px; color: var(--color-muted); font-size: var(--text-xs); text-decoration: none; }
 .note-link span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
 .note-link :global(svg) { flex: none; }
 .note-link:hover { color: var(--color-accent-hover); text-decoration: underline; }
 .description-indicator { display: inline-flex; align-items: center; gap: var(--space-1); }
 .task-project, .task-date { color: var(--color-muted); font-size: var(--text-xs); }
 .task-project { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
 .task-date { font-variant-numeric: tabular-nums; }
 .overdue { color: var(--color-danger); font-weight: 600; }
 .due-today { color: var(--color-accent-hover); font-weight: 650; }
 .due-tomorrow { color: var(--color-text); font-weight: 600; }
 .task-date-cell { position: relative; display: flex; align-items: center; min-width: 0; min-height: 40px; }
 .due-actions { position: absolute; top: 50%; left: -4px; z-index: 1; display: flex; gap: var(--space-1); width: max-content; padding: 2px 4px; border-radius: var(--radius-sm); background: var(--color-surface-hover); opacity: 0; pointer-events: none; transform: translateY(-50%); transition: opacity var(--transition-fast); }
 .task-row:hover .due-actions, .task-row:focus-within .due-actions { opacity: 1; pointer-events: auto; }
 .task-row:hover .task-date, .task-row:focus-within .task-date { visibility: hidden; }
 .due-actions button { padding: 2px 4px; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--color-accent-hover); font-size: var(--text-xs); }
 .due-actions button:hover:not(:disabled) { background: var(--color-selected); }
 .due-actions button:disabled { color: var(--color-muted); opacity: .65; }
 .task-priority-cell { position: relative; display: flex; align-items: center; min-width: 0; min-height: 40px; }
 .task-priority { color: var(--color-muted); font-size: var(--text-xs); }
 .task-priority > span { font-weight: 650; }
 .task-priority.urgent { color: var(--color-danger); }
 .task-priority.high { color: var(--color-warning); }
 .priority-actions { position: absolute; top: 50%; left: -4px; z-index: 1; display: flex; width: max-content; padding: 2px 4px; border-radius: var(--radius-sm); background: var(--color-surface-hover); opacity: 0; pointer-events: none; transform: translateY(-50%); transition: opacity var(--transition-fast); }
 .task-row:hover .priority-actions, .task-row:focus-within .priority-actions { opacity: 1; pointer-events: auto; }
 .task-row:hover .task-priority-cell:has(.priority-actions) .task-priority, .task-row:focus-within .task-priority-cell:has(.priority-actions) .task-priority { visibility: hidden; }
 .priority-actions button { margin-right: var(--space-1); padding: 2px 4px; border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--color-accent-hover); font-size: var(--text-xs); font-variant-numeric: tabular-nums; }
 .priority-actions button:last-child { margin-right: 0; }
 .priority-actions button.urgent { color: var(--color-danger); }
 .priority-actions button.high { color: var(--color-warning); }
 .priority-actions button:hover:not(:disabled) { background: var(--color-selected); }
 .priority-actions button:disabled { color: var(--color-muted); opacity: .65; }
 .pending { opacity: .7; }
 .completed .task-title { color: var(--color-muted); text-decoration: line-through; }
 .mobile-project, .mobile-due, .mobile-priority { display: none; }
 @media (max-width: 1100px) {
  .task-row { gap: var(--space-2); }
  .task-fields { grid-template-columns: 60px 100px 85px; gap: var(--space-2); }
  .task-fields.show-project { grid-template-columns: 60px 100px 95px 85px; }
 }
 @media (max-width: 900px) {
  .task-row { grid-template-columns: 30px minmax(0, 1fr); gap: 0 var(--space-1); padding: 5px var(--space-2) 1px; }
  .complete-task { width: 30px; height: 36px; }
  .task-open { grid-column: 2; grid-template-rows: 1fr 1fr; gap: 0; min-height: 38px; padding: 0; }
  .task-title, .task-meta { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .task-title { font-size: var(--text-sm); }
  .task-meta { flex-wrap: nowrap; gap: var(--space-2); font-size: 11px; }
  .task-meta > * { flex: none; }
  .mobile-project, .mobile-due, .mobile-priority { display: inline; }
  .task-fields, .task-fields.show-project { display: none; }
  .due-actions, .priority-actions { display: none; }
 }
 @media (hover: none) {
  .task-row, .task-fields { align-items: start; }
  .due-actions, .priority-actions { position: static; background: transparent; opacity: 1; pointer-events: auto; }
  .task-date-cell, .task-priority-cell { flex-direction: column; align-items: flex-start; }
  .task-row:hover .task-date, .task-row:focus-within .task-date, .task-row:hover .task-priority, .task-row:focus-within .task-priority { visibility: visible; }
 }
</style>
