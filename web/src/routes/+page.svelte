<script lang="ts">
 import { enhance } from '$app/forms';
 import { page } from '$app/state';
 import { goto, invalidateAll } from '$app/navigation';
 import { onMount, tick, untrack } from 'svelte';
 import { shouldReturnCaptureFocus } from '$lib/capture-focus';
 import { parseQuickTask, type QuickTaskDefaults } from '$lib/task-input';
 import { applyOptimisticTasks, makeOptimisticTask } from '$lib/optimistic-tasks';
 import { buildTaskGroups, contextCookie, contextTags, inContext, localDate, dueDate, dateLabel, taskContexts, urgencyScore, type TaskContext, type TaskView, type TaskSort, type ViewTask } from '$lib/task-views';
 import { countByProject, mergeProjectEntries } from '$lib/project-registry';
 import AppShell from '$lib/components/AppShell.svelte';
 import TaskRow from '$lib/components/TaskRow.svelte';
 import TaskEditor from '$lib/components/TaskEditor.svelte';
 import Icon from '$lib/components/Icon.svelte';
 import PomodoroTimer from '$lib/components/PomodoroTimer.svelte';
 import '$lib/styles/tasks.css';
 import type { PageProps } from './$types';
 let { data, form }: PageProps = $props();
 /** A successful capture used to replace `form` via `update()`. Skipping that leaves an older action error on screen, so hide the current one until the next action replaces it. */
 let hideFormError = $state(false);
 let trackedForm = untrack(() => form);
 $effect(() => {
  if (form === trackedForm) return;
  trackedForm = form;
  hideFormError = false;
 });
 let today = $state(localDate());
 let liveClock = $state<Date | null>(null);
 let now = $derived(liveClock ?? new Date(data.renderedAt));
 let quickInput = $state('');
 let quickField: HTMLInputElement;
 let todayField: HTMLInputElement;
 let inputRevision = 0;
 let search = $state('');
 let sort = $state<TaskSort>('urgency');
 let error = $state('');
 let feedback = $state('');
 let selectedTask = $state<ViewTask | null>(null);
 let pendingCreates = $state<ViewTask[]>([]);
 let dueOverrides = $state<Record<string, string | null>>({});
 let priorityOverrides = $state<Record<string, string>>({});
 let pendingDueIds = $state<string[]>([]);
 let pendingPriorityIds = $state<string[]>([]);
 let pendingCompletionIds = $state<string[]>([]);
 let completionClearCandidates = $state<Record<string, string>>({});
 let completionToast = $state('');
 let completionToastTimer: ReturnType<typeof setTimeout> | undefined;
 let flashTaskId = $state('');
 let flashTimer: ReturnType<typeof setTimeout> | undefined;
 const titles: Record<TaskView, string> = {today:'Today', upcoming:'Upcoming', all:'All tasks', inbox:'Inbox', project:'Project', completed:'Recently completed'};
 let view = $derived((Object.keys(titles).includes(page.url.searchParams.get('view') ?? '') ? page.url.searchParams.get('view') : 'today') as TaskView);
 let project = $derived(page.url.searchParams.get('project') ?? '');
 let title = $derived(view === 'project' ? project || 'Project' : titles[view]);
 let projectStats = $derived(data.projectTaskStats[project] ?? { total: 0, completed: 0 });
 let projectCompletion = $derived(projectStats.total ? Math.round(projectStats.completed / projectStats.total * 100) : 0);
 let serverOpenTasks = $derived(data.projects.flatMap(group => group.tasks));
 /** `none` and an empty value both mean the shortcut cleared the date. A missing key means no pending change. */
 function dueOverride(value: string): string | null {
  return value && value !== 'none' ? value : null;
 }
 function withPendingFields(task: ViewTask): ViewTask {
  const hasDue = Object.hasOwn(dueOverrides, task.id);
  const priority = priorityOverrides[task.id];
  if (!hasDue && priority === undefined) return task;
  return { ...task, ...(hasDue ? { dueAt: dueOverrides[task.id] } : {}), ...(priority === undefined ? {} : { priority }) };
 }
 let openTasks = $derived(serverOpenTasks.map(withPendingFields));
 let taskState = $derived(applyOptimisticTasks(openTasks, data.completedTasks, pendingCreates, pendingCompletionIds));
 /** Set on switching so the page responds before the reload that would bring the cookie back. */
 let chosenContext = $state<TaskContext | null>(null);
 let context = $derived(chosenContext ?? data.context);
 const contextLabels: Record<TaskContext, string> = { all: 'All', work: 'Work', home: 'Home' };
 let otherContextTag = $derived(contextTags.find(tag => tag !== context));
 let allTasks = $derived(taskState.open.filter(task => inContext(task, context)));
 let completedTasks = $derived(taskState.completed);
 function chooseContext(next: TaskContext) {
  chosenContext = next;
  document.cookie = `${contextCookie}=${next}; path=/; max-age=31536000; samesite=lax`;
 }
 let topPriorities = $derived([...allTasks]
  .map(task => ({ id: task.id, summary: task.summary, project: task.project, score: urgencyScore(task, now) }))
  .sort((a, b) => b.score - a.score || a.summary.localeCompare(b.summary))
  .slice(0, 3));
 /**
  * The registry comes from the server, but task counts are recomputed here so a project invented by
  * an optimistic capture appears immediately rather than after the reload. Projects with neither a
  * task nor a note are hidden on this page - they are managed from the notebook sidebar.
  */
 let noteCounts = $derived(Object.fromEntries(data.projectEntries.map(entry => [entry.name, entry.noteCount])));
 let projects = $derived(mergeProjectEntries(data.projectEntries.map(entry => entry.name), countByProject(allTasks), noteCounts)
  .filter(entry => entry.taskCount > 0 || entry.noteCount > 0));
 let counts = $derived({today: allTasks.filter(t => t.dueAt && dueDate(t.dueAt) <= today).length, all:allTasks.length, inbox:allTasks.filter(t => !t.project).length});
 let dueToday = $derived(allTasks.filter(t => t.dueAt && dueDate(t.dueAt) === today).length);
 let overdue = $derived(allTasks.filter(t => t.dueAt && dueDate(t.dueAt) < today).length);
 let undated = $derived(allTasks.filter(t => !t.dueAt).length);
 let unfilteredGroups = $derived(buildTaskGroups(view === 'completed' ? completedTasks : taskState.open, { view, today, project, search, sort, now }));
 let groups = $derived(unfilteredGroups
  .map(group => ({ ...group, tasks: group.tasks.filter(task => inContext(task, context)) }))
  .filter(group => group.tasks.length));
 let visibleCount = $derived(groups.reduce((sum, group) => sum + group.tasks.length, 0));
 let hiddenByContext = $derived(unfilteredGroups.reduce((sum, group) => sum + group.tasks.length, 0) - visibleCount);
 let captureStatus = $derived(pendingCreates.length
  ? `${pendingCreates.length} ${pendingCreates.length === 1 ? 'task' : 'tasks'} syncing…`
  : feedback);
 /** The open view fills in what the typed input leaves out, and says so in the hint line. */
 let captureDefaults: QuickTaskDefaults = $derived({
  ...(view === 'today' ? { dueDate: today } : view === 'project' && project ? { project } : {}),
  ...(context === 'all' ? {} : { tag: context, tagChoices: contextTags })
 });
 let preview = $derived(parseQuickTask(quickInput, today, captureDefaults));
 onMount(() => {
  const refresh = () => { liveClock = new Date(); today = localDate(liveClock); };
  refresh(); const timer = window.setInterval(refresh, 60_000);
  window.addEventListener('focus', refresh);
  return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); clearTimeout(completionToastTimer); clearTimeout(flashTimer); };
 });
 function clearSearch() { search = ''; }
 /**
  * Jumps to a task's row rather than opening the editor: completing it, moving its due date and
  * opening the detail all live on the row, and the editor can only do the last of those.
  */
 async function focusTask(id: string) {
  if (!groups.some(group => group.tasks.some(task => task.id === id))) {
   search = '';
   if (view !== 'all') await goto('/?view=all', { noScroll: true, keepFocus: true });
   await tick();
  }
  let row = document.getElementById(`task-${id}`);
  if (!row) { await tick(); row = document.getElementById(`task-${id}`); }
  row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  clearTimeout(flashTimer);
  flashTaskId = '';
  await tick(); // Restarts the highlight when the same task is picked twice in a row.
  flashTaskId = id;
  flashTimer = setTimeout(() => flashTaskId = '', 1500);
 }
 function beginCompletion(id: string) {
  const task = openTasks.find(item => item.id === id);
  if (task && openTasks.filter(item => item.project === task.project).length === 1) {
   completionClearCandidates = { ...completionClearCandidates, [id]: task.project || 'Inbox' };
  }
  pendingCompletionIds = [...pendingCompletionIds, id];
 }
 function settleCompletion(id: string, succeeded: boolean) {
  pendingCompletionIds = pendingCompletionIds.filter(value => value !== id);
  const projectName = completionClearCandidates[id];
  if (succeeded && projectName) {
   completionToast = `Project clear · ${projectName}`;
   clearTimeout(completionToastTimer);
   completionToastTimer = setTimeout(() => completionToast = '', 1800);
  }
  const { [id]: _completed, ...remaining } = completionClearCandidates;
  completionClearCandidates = remaining;
 }
 function beginDueChange(id: string, dueDate: string) {
  dueOverrides = { ...dueOverrides, [id]: dueOverride(dueDate) };
  pendingDueIds = [...pendingDueIds, id];
 }
 /** Clears the override either way: on success the refreshed server date has already replaced it. */
 function settleDueChange(id: string, dueDate: string, succeeded: boolean) {
  pendingDueIds = pendingDueIds.filter(value => value !== id);
  if (dueOverrides[id] !== dueOverride(dueDate)) return;
  const { [id]: _settled, ...remaining } = dueOverrides;
  dueOverrides = remaining;
 }
 function beginPriorityChange(id: string, priority: string) {
  priorityOverrides = { ...priorityOverrides, [id]: priority };
  pendingPriorityIds = [...pendingPriorityIds, id];
 }
 /** Drops the override once this request settles, unless a newer priority click replaced it. */
 function settlePriorityChange(id: string, priority: string, succeeded: boolean) {
  pendingPriorityIds = pendingPriorityIds.filter(value => value !== id);
  if (priorityOverrides[id] !== priority) return;
  const { [id]: _settled, ...remaining } = priorityOverrides;
  priorityOverrides = remaining;
 }
 /**
  * Puts the caret back in the capture box after a save. A successful `update()` moves focus to the
  * document, then again from a timer, so refocusing in the same turn loses. This only acts when
  * focus is on the page or the submit button — a click into search or a task keeps that target.
  */
 function returnCaptureFocus() {
  if (selectedTask) return;
  const field = document.getElementById('quick-task');
  if (!(field instanceof HTMLInputElement)) return;
  const button = field.form?.querySelector('button') ?? null;
  if (!shouldReturnCaptureFocus(document.activeElement, field, [document.body, document.documentElement, button])) return;
  field.focus({ preventScroll: true });
  const end = field.value.length;
  field.setSelectionRange(end, end);
 }
</script>
<svelte:window onkeydown={(event) => {
 if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !selectedTask) { event.preventDefault(); quickField?.focus(); }
}} />
<svelte:head><title>{title} · Dstask</title><meta name="description" content="Your shared tasks, with space to focus on today." /></svelte:head>
<AppShell active={view} {project} {projects} {topPriorities} projectColors={data.projectColors} email={data.user.email} {counts} onselectpriority={focusTask}>
 <main class="tasks-page">
  <header class="page-heading"><div><h1>{title}</h1><p>{#if view === 'today'}<time datetime={today}>{dateLabel(today, { weekday: 'short' })}</time> <span aria-hidden="true">·</span> {dueToday} due today <span aria-hidden="true">·</span> <span class:attention={overdue > 0}>{overdue} overdue</span>{:else if view === 'completed'}Your 25 most recently completed tasks.{:else if view === 'upcoming'}A little perspective on what’s ahead.{:else if view === 'inbox'}A place for tasks that don’t have a project yet.{:else if view !== 'project'}{visibleCount} {visibleCount === 1 ? 'task' : 'tasks'} in view{/if}</p>{#if view === 'project' && projectStats.total}<div class="project-progress-summary"><div class="project-progress" role="progressbar" aria-label={`${title} completion`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={projectCompletion}><span style={`--progress: ${projectCompletion / 100}`}></span></div><p>{projectCompletion}% complete <span aria-hidden="true">·</span> {projectStats.completed} of {projectStats.total} tasks</p></div>{/if}</div><div class="page-heading-aside"><PomodoroTimer /><div class="context-switch" role="group" aria-label="Context">{#each taskContexts as option}<button type="button" aria-pressed={context === option} onclick={() => chooseContext(option)}>{contextLabels[option]}</button>{/each}</div></div></header>
  <form class="capture" method="POST" action="?/create" use:enhance={({ formData }) => {
   const submittedText = String(formData.get('quick') ?? '');
   const submittedToday = String(formData.get('today') ?? today);
   const submittedInputRevision = inputRevision;
   const tempTask = makeOptimisticTask(`optimistic-${crypto.randomUUID()}`, submittedText, submittedToday, captureDefaults);
   if (tempTask) {
    pendingCreates = [...pendingCreates, tempTask];
    quickInput = '';
   }
   feedback = '';
   error = '';
   return async ({ result }) => {
    try {
     if (result.type === 'success') {
      const createdTask = result.data?.task as ViewTask | undefined;
      if (!createdTask) throw new Error('The server did not return the created task.');
      feedback = tempTask ? `Added ${tempTask.summary}.` : 'Task added.';
      hideFormError = true;
      // Reload before dropping the placeholder, so the row never blinks out between the two.
      // `update()` would refresh too, but its success path moves focus to the document — the last
      // step on a timer — so the caret leaves this box once the save finishes. Anything typed
      // while the request was in flight stays, because this path does not reset the form.
      await invalidateAll();
     } else {
      feedback = '';
      const reason = result.type === 'failure'
       ? String(result.data?.error ?? 'Check the task and try again.')
       : 'Could not confirm the task.';
      error = tempTask ? `Could not add “${tempTask.summary}”. ${reason}` : reason;
      if (tempTask && inputRevision === submittedInputRevision && !quickInput.trim()) quickInput = submittedText;
     }
    } catch {
     feedback = '';
     error = tempTask
      ? `Could not confirm “${tempTask.summary}”. Check the list before trying again.`
      : 'Could not confirm the new task. Check the list before trying again.';
     if (tempTask && inputRevision === submittedInputRevision && !quickInput.trim()) quickInput = submittedText;
    } finally {
     if (tempTask) pendingCreates = pendingCreates.filter(task => task.id !== tempTask.id);
     // The list refresh can replace the field, and a late focus reset can still land on the document.
     await tick();
     await tick();
     returnCaptureFocus();
     setTimeout(returnCaptureFocus);
    }
   };
  }} onsubmit={() => { today = localDate(); todayField.value = today; }}>
   <div class="capture-line"><Icon name="plus" size={20} /><label class="sr-only" for="quick-task">Quick add task</label><input bind:this={quickField} bind:value={quickInput} oninput={() => inputRevision += 1} id="quick-task" name="quick" maxlength="700" placeholder="What needs doing?" required /><input bind:this={todayField} type="hidden" name="today" value={today} /><input type="hidden" name="defaultProject" value={captureDefaults.project ?? ''} /><input type="hidden" name="defaultDue" value={captureDefaults.dueDate ? 'today' : ''} /><input type="hidden" name="defaultContext" value={context} /><kbd class="capture-shortcut">⌘K</kbd><button class="button button-primary">Add task</button></div>
   <div class="capture-hint" class:has-input={!!quickInput.trim()}>{#if quickInput.trim()}{#if preview.error}<span class="attention">{preview.error}</span>{:else}{preview.project ? `@${preview.project}` : 'Inbox'} · {preview.priority}{preview.dueDate ? ` · ${dateLabel(preview.dueDate)}` : ' · No due date'}{#each preview.tags as tag} <span>#{tag}</span>{/each}{/if}{:else}{#if captureDefaults.project}Added to <code>@{captureDefaults.project}</code> unless you type <code>@inbox</code>. {:else if captureDefaults.dueDate}Due today unless you type <code>due:none</code>. {/if}{#if captureDefaults.tag}Tagged <code>#{captureDefaults.tag}</code> unless you type <code>#{otherContextTag}</code>. {/if}Use <code>@project</code>, <code>#tag</code>, <code>due:YYYY-MM-DD</code> or <code>P1</code>. <span>⌘/Ctrl K to focus.</span>{/if}</div>
  </form>
  {#if error || (!hideFormError && form?.error)}<p class="notice notice-error" role="alert">{error || form?.error}</p>{/if}
  <div class="capture-feedback" role="status">{captureStatus}</div>
  <div class="task-toolbar"><label class="task-search"><Icon name="search" size={17} /><span class="sr-only">Search tasks</span><input type="search" bind:value={search} placeholder="Search tasks…" /></label><label class="sort-control"><span>Sort</span><select bind:value={sort} aria-label="Sort tasks"><option value="urgency">Urgency</option><option value="due">Due date</option><option value="priority">Priority</option><option value="title">Task name</option></select></label></div>
  {#if search}<div class="active-filters"><span>{visibleCount} matching {visibleCount === 1 ? 'task' : 'tasks'}</span><button class="button button-quiet" onclick={clearSearch}>Clear search</button></div>{/if}
  <section class="task-groups" aria-label={`${title} tasks`}>
   {#each groups as group (`${view}-${project}-${group.key}`)}
    <details class="task-group" open><summary class:overdue-heading={group.label === 'Overdue'}><Icon name="chevron" size={15} /><span>{group.label}</span><span class="count">{group.tasks.length}</span></summary><ul>{#each group.tasks as task (task.id)}<TaskRow {task} {today} {now} flash={flashTaskId === task.id} projectColors={data.projectColors} showProject={view === 'today' || view === 'upcoming'} pendingCompletion={pendingCompletionIds.includes(task.id)} pendingDue={pendingDueIds.includes(task.id)} pendingPriority={pendingPriorityIds.includes(task.id)} onoptimisticcomplete={beginCompletion} oncompletiondone={settleCompletion} onoptimisticdue={beginDueChange} onduedone={settleDueChange} onoptimisticpriority={beginPriorityChange} onprioritydone={settlePriorityChange} onopen={(task) => selectedTask = task} onerror={(message) => error = message} />{/each}</ul></details>
   {:else}
    <div class="empty-state"><Icon name={search ? 'search' : 'check'} size={28} /><h2>{search ? 'No matching tasks' : view === 'today' ? 'A little room to breathe.' : view === 'completed' ? 'Your finished work will appear here.' : 'Nothing here yet.'}</h2><p>{search ? 'Try another search or clear it.' : view === 'today' ? 'Nothing is due today or in the next seven days.' : view === 'upcoming' ? 'Add a due date to a task to see it here.' : 'Capture a task above whenever something needs your attention.'}</p>{#if search}<button class="button" onclick={clearSearch}>Clear search</button>{:else if view === 'today' || view === 'upcoming'}<a class="button" href="/?view=all">Browse all tasks</a>{/if}</div>
   {/each}
  </section>
  {#if hiddenByContext}<p class="undated-hint">{hiddenByContext} {hiddenByContext === 1 ? 'task is' : 'tasks are'} hidden by the {contextLabels[context]} context. <button type="button" class="link-button" onclick={() => chooseContext('all')}>Show all</button></p>{/if}
  {#if (view === 'today' || view === 'upcoming') && undated}<p class="undated-hint">{undated} {undated === 1 ? 'task has' : 'tasks have'} no due date. <a href="/?view=all">Find them in All tasks</a></p>{/if}
 </main>
</AppShell>
{#if completionToast}<div class="completion-toast" role="status" aria-live="polite"><Icon name="check" size={16} />{completionToast}</div>{/if}
{#if selectedTask}{#key selectedTask.id}<TaskEditor task={selectedTask} projects={projects.map(p => p.name)} notes={data.notes} onclose={() => selectedTask = null} />{/key}{/if}
