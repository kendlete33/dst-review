<script lang="ts">
	import { onMount } from 'svelte';
	import { deserialize } from '$app/forms';
	import { page } from '$app/state';
	import { pushState, replaceState } from '$app/navigation';
	import { untrack } from 'svelte';
	import AppShell from '$lib/components/AppShell.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import NoteDocumentEditor from '$lib/components/NoteDocumentEditor.svelte';
	import NoteTaskPanel from '$lib/components/NoteTaskPanel.svelte';
	import { EMPTY_NOTE_DOCUMENT, extractPlainText, type NoteDocument } from '$lib/note-document';
	import { localDate, projectAccent, type ViewTask } from '$lib/task-views';
	import '$lib/styles/notes.css';
	import type { PageProps } from './$types';

	type Snapshot = { title: string; body: NoteDocument; folderPath: string | null };
	type NoteTab = {
		key: string;
		id: string | null;
		title: string;
		body: NoteDocument;
		folderPath: string | null;
		savedSnapshot: Snapshot | null;
		status: 'ready' | 'saving' | 'error';
		error?: string;
		updatedAt: Date | string | null;
	};
	type NoteSummary = { id: string; title: string; folderPath: string | null; updatedAt: Date | string; preview: string; searchText: string };
	let { data }: PageProps = $props();

	function copyNoteDocument(body: NoteDocument): NoteDocument {
		return JSON.parse(JSON.stringify(body)) as NoteDocument;
	}
	function snapshotOf(tab: NoteTab): Snapshot {
		return { title: tab.title, body: copyNoteDocument(tab.body), folderPath: tab.folderPath };
	}
	function activateTab(key: string, historyMode: 'push' | 'replace' | 'none' = 'push') {
		activeKey = key;
		openError = '';
		if (historyMode === 'none') return;
		const tab = tabs.find((item) => item.key === key);
		if (!tab || typeof window === 'undefined') return;
		const url = new URL(window.location.href);
		if (tab.id) url.searchParams.set('note', tab.id);
		else url.searchParams.delete('note');
		const relativeUrl = `${url.pathname}${url.search}${url.hash}`;
		const state = { noteTabKey: key };
		if (historyMode === 'replace') replaceState(relativeUrl, state);
		else pushState(relativeUrl, state);
	}
	function tabFromNote(note: { id: string; title: string; body: unknown; folderPath: string | null; updatedAt: Date | string }): NoteTab {
		const body = note.body as NoteDocument;
		return { key: crypto.randomUUID(), id: note.id, title: note.title, body: copyNoteDocument(body), folderPath: note.folderPath, savedSnapshot: { title: note.title, body: copyNoteDocument(body), folderPath: note.folderPath }, status: 'ready', updatedAt: note.updatedAt };
	}
	function isTabDirty(tab: NoteTab) {
		const saved = tab.savedSnapshot;
		return !saved || tab.title !== saved.title || tab.folderPath !== saved.folderPath || JSON.stringify(tab.body) !== JSON.stringify(saved.body);
	}

	let tabs = $state<NoteTab[]>(untrack(() => data.selectedNote ? [tabFromNote(data.selectedNote)] : []));
	let activeKey = $state<string | null>(untrack(() => tabs[0]?.key ?? null));
	let noteSummaries = $state<NoteSummary[]>(untrack(() => [...data.notes]));
	let folderRows = $state(untrack(() => [...data.folders]));
	let taskCounts = $derived(Object.fromEntries(data.projectEntries.map((entry) => [entry.name, entry.taskCount])));
	type LinkedTask = ViewTask & { noteId?: string | null };
	let linkedTasks = $state<LinkedTask[]>(untrack(() => data.tasks as LinkedTask[]));
	let pendingTaskIds = $state<string[]>([]);
	let taskError = $state('');

	/** Captures a task from the open note. The note must be saved first; a draft has no id. */
	async function addTaskToNote(quick: string) {
		const noteId = activeTab?.id;
		if (!noteId) { taskError = 'Save the note before adding tasks to it.'; return; }
		taskError = '';
		const formData = new FormData();
		formData.set('noteId', noteId);
		formData.set('quick', quick);
		formData.set('today', localDate());
		try {
			const result = await postAction('createTask', formData);
			const task = result.task as LinkedTask | undefined;
			if (task) linkedTasks = [...linkedTasks, task];
		} catch (error) {
			taskError = error instanceof Error ? error.message : 'That task could not be added.';
		}
	}

	async function toggleNoteTask(id: string, completed: boolean) {
		taskError = '';
		pendingTaskIds = [...pendingTaskIds, id];
		const previous = linkedTasks;
		linkedTasks = linkedTasks.map((task) => task.id === id ? { ...task, completed } : task);
		const formData = new FormData();
		formData.set('id', id);
		formData.set('completed', String(completed));
		try {
			await postAction('toggleTask', formData);
		} catch (error) {
			linkedTasks = previous;
			taskError = error instanceof Error ? error.message : 'That task could not be updated.';
		} finally {
			pendingTaskIds = pendingTaskIds.filter((value) => value !== id);
		}
	}
	let search = $state('');
	let selectedFolder = $state<string | null>(untrack(() => data.selectedFolder));
	let newFolderOpen = $state(false);
	let openError = $state('');
	const openingNotes = new Map<string, Promise<void>>();
	const creatingWikilinks = new Map<string, Promise<void>>();
	let activeTab = $derived(tabs.find((tab) => tab.key === activeKey) ?? null);
	let dirty = $derived(activeTab ? isTabDirty(activeTab) : false);
	let plainText = $derived(activeTab ? extractPlainText(activeTab.body) : '');
	let wordCount = $derived(plainText ? plainText.split(/\s+/).filter(Boolean).length : 0);
	let charCount = $derived(plainText.length);
	let visibleNotes = $derived(noteSummaries.filter((note) => {
		if (selectedFolder === null && note.folderPath !== null) return false;
		if (selectedFolder && note.folderPath !== selectedFolder) return false;
		const query = search.trim().toLowerCase();
		return !query || `${note.title} ${note.folderPath ?? ''} ${note.searchText ?? note.preview ?? ''}`.toLowerCase().includes(query);
	}));
	const notesForFolder = (path: string | null) => visibleNotes.filter((note) => note.folderPath === path);

	function createDraft(folderPath: string | null) {
		const used = new Set(tabs.filter((tab) => tab.id === null).map((tab) => /^untitled \((\d+)\)$/i.exec(tab.title)?.[1]).filter(Boolean));
		let number = 1;
		while (used.has(String(number))) number++;
		const tab: NoteTab = { key: crypto.randomUUID(), id: null, title: `untitled (${number})`, body: copyNoteDocument(EMPTY_NOTE_DOCUMENT), folderPath, savedSnapshot: null, status: 'ready', updatedAt: null };
		tabs = [...tabs, tab];
		activateTab(tab.key);
	}

	function updateTab(key: string, update: Partial<NoteTab>) {
		tabs = tabs.map((tab) => tab.key === key ? { ...tab, ...update } : tab);
	}

	async function postAction(action: string, formData: FormData): Promise<Record<string, unknown>> {
		const response = await fetch(`?/${action}`, { method: 'POST', body: formData });
		const result = deserialize(await response.text());
		if (result.type === 'failure') {
			const error = (result.data as { error?: string } | undefined)?.error;
			throw new Error(error || 'The request could not be completed.');
		}
		if (result.type !== 'success') throw new Error('The request could not be completed.');
		return (result.data ?? {}) as Record<string, unknown>;
	}

	async function openNote(id: string, historyMode: 'push' | 'none' = 'push') {
		const existing = tabs.find((tab) => tab.id === id);
		if (existing) { activateTab(existing.key, historyMode); return; }
		const pending = openingNotes.get(id);
		if (pending) {
			await pending;
			const opened = tabs.find((tab) => tab.id === id);
			if (opened) activateTab(opened.key, historyMode);
			return;
		}
		openError = '';
		const request = (async () => {
			const formData = new FormData();
			formData.set('id', id);
			try {
				const result = await postAction('openNote', formData);
				const note = result.note as { id: string; title: string; body: unknown; folderPath: string | null; updatedAt: string };
				const opened = tabFromNote(note);
				tabs = [...tabs, opened];
				activateTab(opened.key, historyMode);
			} catch (error) {
				openError = error instanceof Error ? error.message : 'The note could not be opened.';
			} finally {
				openingNotes.delete(id);
			}
		})();
		openingNotes.set(id, request);
		await request;
	}

	async function openOrCreateWikilink(title: string) {
		const normalizedTitle = title.trim();
		if (!normalizedTitle) return;
		const key = normalizedTitle.toLocaleLowerCase();
		const pending = creatingWikilinks.get(key);
		if (pending) { await pending; return; }
		const request = (async () => {
			const existing = noteSummaries.find((note) => note.title.toLocaleLowerCase() === key);
			if (existing) { await openNote(existing.id); return; }
			const draft: NoteTab = {
				key: crypto.randomUUID(), id: null, title: normalizedTitle,
				body: copyNoteDocument(EMPTY_NOTE_DOCUMENT), folderPath: activeTab?.folderPath ?? null,
				savedSnapshot: null, status: 'ready', updatedAt: null
			};
			tabs = [...tabs, draft];
			activateTab(draft.key);
			await saveTab(draft.key);
		})();
		creatingWikilinks.set(key, request);
		try { await request; } finally { creatingWikilinks.delete(key); }
	}

	async function saveTab(key: string): Promise<boolean> {
		const tab = tabs.find((item) => item.key === key);
		if (!tab) return false;
		if (!isTabDirty(tab)) return true;
		if (tab.status === 'saving') return false;
		const savedTitle = tab.title.trim();
		if (!savedTitle) {
			updateTab(key, { status: 'error', error: 'Give the note a title before saving.' });
			return false;
		}
		const captured = { ...snapshotOf(tab), id: tab.id };
		updateTab(key, { status: 'saving', error: undefined });
		const formData = new FormData();
		formData.set('id', captured.id ?? '');
		formData.set('title', savedTitle);
		formData.set('body', JSON.stringify(captured.body));
		formData.set('folderPath', captured.folderPath ?? '');
		try {
			const result = await postAction('saveNote', formData);
			const note = result.note as { id: string; title: string; body: NoteDocument; folderPath: string | null; updatedAt: string };
			const saved: Snapshot = { title: note.title, body: copyNoteDocument(note.body), folderPath: note.folderPath };
			const current = tabs.find((item) => item.key === key);
			if (!current) return false;
			const unchangedDuringSave = current.title === captured.title && current.folderPath === captured.folderPath && JSON.stringify(current.body) === JSON.stringify(captured.body);
			updateTab(key, {
				id: note.id,
				...(unchangedDuringSave ? { title: note.title, body: copyNoteDocument(note.body), folderPath: note.folderPath } : {}),
				savedSnapshot: saved,
				status: 'ready',
				error: undefined,
				updatedAt: note.updatedAt
			});
			if (current.id === null && activeKey === key) activateTab(key, 'replace');
			const text = extractPlainText(note.body);
			const summary = { id: note.id, title: note.title, folderPath: note.folderPath, updatedAt: note.updatedAt, preview: text.slice(0, 140), searchText: text.slice(0, 5000) };
			const index = noteSummaries.findIndex((item) => item.id === note.id);
			noteSummaries = index < 0 ? [summary, ...noteSummaries] : noteSummaries.map((item) => item.id === note.id ? summary : item);
			return true;
		} catch (error) {
			updateTab(key, { status: 'error', error: error instanceof Error ? error.message : 'Save failed. Try again.' });
			return false;
		}
	}

	async function closeTab(key: string) {
		const index = tabs.findIndex((tab) => tab.key === key);
		if (index < 0) return;
		const tab = tabs[index];
		if (tab.status === 'saving') return;
		if (isTabDirty(tab) && !confirm(`Discard unsaved changes to “${tab.title}”?`)) return;
		const wasActive = activeKey === key;
		tabs = tabs.filter((item) => item.key !== key);
		if (wasActive) activeKey = tabs[Math.min(index, tabs.length - 1)]?.key ?? null;
		if (wasActive && activeKey) activateTab(activeKey);
	}

	async function deleteActiveNote() {
		if (!activeTab?.id || activeTab.status === 'saving') return;
		const tab = activeTab;
		const id = tab.id ?? '';
		if (!confirm(`Delete “${tab.title}”? This cannot be undone.`)) return;
		const formData = new FormData();
		formData.set('id', id);
		try {
			await postAction('deleteNote', formData);
			noteSummaries = noteSummaries.filter((note) => note.id !== id);
			tabs = tabs.filter((item) => item.key !== tab.key);
			activeKey = tabs[0]?.key ?? null;
			if (activeKey) activateTab(activeKey, 'replace');
			else replaceState('/notes', {});
		} catch (error) {
			updateTab(tab.key, { status: 'error', error: error instanceof Error ? error.message : 'Delete failed.' });
		}
	}

	async function createFolder(event: SubmitEvent) {
		event.preventDefault();
		const form = event.currentTarget as HTMLFormElement;
		try {
			const result = await postAction('createFolder', new FormData(form));
			const path = String(result.path ?? '');
			if (path && !folderRows.some((folder) => folder.path === path)) folderRows = [...folderRows, { path, createdAt: new Date() }].sort((a, b) => a.path.localeCompare(b.path));
			selectedFolder = path;
			form.reset();
			newFolderOpen = false;
		} catch (error) {
			openError = error instanceof Error ? error.message : 'Directory could not be created.';
		}
	}

	function handleGlobalKeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
			event.preventDefault();
			if (activeKey) void saveTab(activeKey);
		}
	}
	function handleHistoryPop() {
		const url = new URL(window.location.href);
		if (!url.pathname.replace(/\/$/, '').endsWith('/notes')) return;
		const id = url.searchParams.get('note');
		const noteTab = id ? tabs.find((item) => item.id === id) : null;
		if (noteTab) { activateTab(noteTab.key, 'none'); return; }
		if (id) { void openNote(id, 'none'); return; }
		const stateKey = (page.state as { noteTabKey?: string }).noteTabKey;
		const tab = stateKey ? tabs.find((item) => item.key === stateKey) : null;
		if (tab) { activateTab(tab.key, 'none'); return; }
		activeKey = tabs[0]?.key ?? null;
	}
	onMount(() => {
		if (activeTab) activateTab(activeTab.key, 'replace');
	});
	function shortDate(value: Date | string | null) {
		if (!value) return '';
		return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
	}
</script>

<svelte:window onkeydown={handleGlobalKeydown} onpopstate={handleHistoryPop} />

<svelte:head>
	<title>{activeTab?.title ? `${activeTab.title} · Notes · Dstask` : 'Notes · Dstask'}</title>
	<meta name="description" content="A focused notebook with rich text editing and simple folders." />
</svelte:head>

{#snippet notesSidebar()}
	<section class="notes-sidebar" aria-label="Notes">
		<div class="notes-sidebar-heading">
			<div><h1>Notes</h1><span>{noteSummaries.length} {noteSummaries.length === 1 ? 'note' : 'notes'}</span></div>
			<button class="button button-quiet icon-button" type="button" aria-label="New note" title="New note" onclick={() => createDraft(selectedFolder || null)}><Icon name="plus" size={18} /></button>
		</div>
		<label class="notes-search">
			<Icon name="search" size={15} />
			<span class="sr-only">Search notes</span>
			<input type="search" bind:value={search} placeholder="Find a note" />
			{#if search}<button type="button" class="clear-search-btn" aria-label="Clear search" onclick={() => search = ''}><Icon name="close" size={13} /></button>{/if}
		</label>
		<nav class="notes-tree" aria-label="Projects and notes">
			<button class="tree-row all-notes-row" class:active={selectedFolder === ''} type="button" aria-current={selectedFolder === '' ? 'page' : undefined} onclick={() => selectedFolder = ''}>
				<Icon name="notes" size={16} /><span>All notes</span><span class="tree-count">{noteSummaries.length}</span>
			</button>
			<div class="tree-group-list">
				{#if selectedFolder === ''}
					{#each folderRows as folder (folder.path)}
						{@const children = notesForFolder(folder.path)}
						<div class="tree-folder">
							<button class="tree-row tree-directory" class:active={selectedFolder === folder.path} type="button" style={`--project-accent: ${projectAccent(folder.path, data.projectColors)}`} onclick={() => selectedFolder = folder.path}><Icon name="folder" size={15} /><span>{folder.path}</span><span class="tree-count">{children.length}{#if taskCounts[folder.path]}<span class="tree-task-count" title={`${taskCounts[folder.path]} open ${taskCounts[folder.path] === 1 ? 'task' : 'tasks'}`}><Icon name="tasks" size={11} />{taskCounts[folder.path]}</span>{/if}</span></button>
							{#if children.length}<ul>{#each children as note (note.id)}<li><button class="tree-row tree-note" class:active={activeTab?.id === note.id} type="button" onclick={() => void openNote(note.id)}><Icon name="notes" size={14} /><span>{note.title}</span>{#if data.noteTaskCounts[note.id]?.open}<span class="tree-count"><Icon name="tasks" size={11} />{data.noteTaskCounts[note.id].open}</span>{/if}</button></li>{/each}</ul>{/if}
						</div>
					{/each}
					{@const unfiled = notesForFolder(null)}
					<div class="tree-folder">
						<button class="tree-row tree-directory unfiled-row" class:active={selectedFolder === null} type="button" onclick={() => selectedFolder = null}><Icon name="folder" size={15} /><span>Unfiled</span><span class="tree-count">{unfiled.length}</span></button>
						{#if unfiled.length}<ul>{#each unfiled as note (note.id)}<li><button class="tree-row tree-note" class:active={activeTab?.id === note.id} type="button" onclick={() => void openNote(note.id)}><Icon name="notes" size={14} /><span>{note.title}</span>{#if data.noteTaskCounts[note.id]?.open}<span class="tree-count"><Icon name="tasks" size={11} />{data.noteTaskCounts[note.id].open}</span>{/if}</button></li>{/each}</ul>{/if}
					</div>
				{:else}
					{@const selectedFolderNotes = notesForFolder(selectedFolder)}
					{#each selectedFolderNotes as note (note.id)}<button class="tree-row tree-note filtered-note" class:active={activeTab?.id === note.id} type="button" onclick={() => void openNote(note.id)}><Icon name="notes" size={14} /><span>{note.title}</span>{#if data.noteTaskCounts[note.id]?.open}<span class="tree-count"><Icon name="tasks" size={11} />{data.noteTaskCounts[note.id].open}</span>{/if}</button>{/each}
				{/if}
				{#if visibleNotes.length === 0}<p class="tree-empty">{search ? 'No notes match your search.' : 'No notes in this project.'}</p>{/if}
			</div>
		</nav>
		<details class="new-folder-toggle" bind:open={newFolderOpen}>
			<summary><Icon name="plus" size={14} /><span>New project</span></summary>
			<form class="new-folder-form" method="POST" action="?/createFolder" onsubmit={createFolder}>
				<input name="name" maxlength="80" placeholder="Project name" required pattern="[^/]+" title="Project name without slashes" />
				<button class="button button-primary" type="submit">Add</button>
			</form>
		</details>
	</section>
{/snippet}

<AppShell active="notes" mode="notes" sidebarContent={notesSidebar} email={data.user.email}>
	<main class="notes-layout">
		{#if tabs.length}
			<section class="note-workspace" aria-label="Note document">
				<div class="note-tabbar" role="tablist" aria-label="Open notes">
					{#each tabs as tab (tab.key)}
						<div class="note-tab" class:active={tab.key === activeKey}>
							<button class="note-tab-select" type="button" role="tab" aria-selected={tab.key === activeKey} onclick={() => activateTab(tab.key)}>
								{#if isTabDirty(tab)}<span class="note-tab-dirty" aria-label="Unsaved changes" title="Unsaved changes"></span>{/if}
								<span class="note-tab-title">{tab.title}</span>
							</button>
							<button class="note-tab-close" type="button" aria-label={`Close ${tab.title}`} title="Close note" disabled={tab.status === 'saving'} onclick={() => void closeTab(tab.key)}><Icon name="close" size={13} /></button>
						</div>
					{/each}
					<button class="note-tab-new" type="button" aria-label="New note tab" title="New note" onclick={() => createDraft(selectedFolder || null)}><Icon name="plus" size={17} /></button>
				</div>
				{#if activeTab}
					<div class="workspace-canvas" role="tabpanel" aria-label={activeTab.title}>
						{#if openError}<p class="notice notice-error" role="alert">{openError}</p>{/if}
						<input class="note-title-input" value={activeTab.title} oninput={(event) => updateTab(activeTab!.key, { title: event.currentTarget.value })} maxlength="200" placeholder="Untitled note" aria-label="Note title" />
						<div class="note-metadata-bar"><span class="metadata-item"><Icon name="calendar" size={13} /><span>{activeTab.updatedAt ? `Updated ${shortDate(activeTab.updatedAt)}` : 'New note'}</span></span><span class="metadata-item">{wordCount} words</span><span class="metadata-item">{charCount} characters</span></div>
						{#key activeTab.key}<div class="editor-surface"><NoteDocumentEditor document={activeTab.body} notes={noteSummaries.map(({ id, title }) => ({ id, title }))} currentNoteId={activeTab.id} onchange={(body) => updateTab(activeTab!.key, { body: body as NoteDocument })} onSave={() => saveTab(activeTab!.key)} onWikilinkOpen={(id) => void openNote(id)} onWikilinkCreate={(title) => void openOrCreateWikilink(title)} /></div>{/key}
						<NoteTaskPanel noteId={activeTab.id} project={activeTab.folderPath} tasks={linkedTasks} pendingIds={pendingTaskIds} oncreate={(quick) => void addTaskToNote(quick)} ontoggle={(id, completed) => void toggleNoteTask(id, completed)} />
						{#if taskError}<p class="notice notice-error" role="alert">{taskError}</p>{/if}
						<div class="workspace-footer">
							<div class="workspace-footer-status" aria-live="polite">
								{#if activeTab.status === 'error'}<span class="save-error-message" role="alert">{activeTab.error}</span>{:else if activeTab.status === 'saving'}<span class="save-status-pill saving">Saving…</span>{/if}
							</div>
							<div class="workspace-footer-actions">
								<button type="button" class="button button-primary save-note-button" disabled={!dirty || activeTab.status === 'saving'} onclick={() => void saveTab(activeTab.key)}>{activeTab.status === 'error' ? 'Retry save' : 'Save'}</button>
								<button class="button delete-note-btn" type="button" disabled={activeTab.status === 'saving'} onclick={() => activeTab?.id ? void deleteActiveNote() : activeTab ? void closeTab(activeTab.key) : undefined}>{activeTab.id ? 'Delete note' : 'Discard draft'}</button>
							</div>
						</div>
					</div>
				{/if}
			</section>
		{:else}
			<section class="notes-empty-state">
				<div class="empty-note-mark"><Icon name="notes" size={25} /></div>
				{#if openError}<p class="notice notice-error" role="alert">{openError}</p>{/if}
				<h1>{noteSummaries.length ? 'Choose a note' : 'Your notebook is empty'}</h1>
				<p>{noteSummaries.length ? 'Select a note from the file list, or start a new one.' : 'Create a note to begin writing.'}</p>
				<button class="button button-primary" type="button" onclick={() => createDraft(selectedFolder || null)}><Icon name="plus" size={16} /><span>New note</span></button>
			</section>
		{/if}
	</main>
</AppShell>
