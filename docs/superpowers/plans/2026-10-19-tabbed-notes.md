# Tabbed Notes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace single-note autosaving with an explicit-save tabbed Notes workspace that preserves independent in-memory edits and marks dirty tabs.

**Architecture:** Keep the notes directory and task models unchanged. Add a same-origin server action to load a full note document on demand and extend the save action to create a note on the first save when a tab has no database ID. Store each open note or draft in client-side tab state; mount one ProseKit editor for the active tab and update its tab snapshot from editor changes.

**Tech Stack:** SvelteKit server actions, Svelte 5 state, ProseKit JSON documents, Drizzle/Postgres, existing Notes CSS.

**Spec:** `docs/superpowers/specs/2026-10-19-tabbed-notes-design.md`

## Global Constraints

- Draft note bodies remain raw ProseMirror JSON and use the existing 200,000-byte, 48-level, and 10,000-element limits.
- New drafts are local only until explicit Save or Cmd/Ctrl+S.
- Existing note rows, note folders, task-attached notes, and the agent Notes API keep their current formats and behavior.
- One ProseKit editor is mounted at a time; inactive tabs retain title, JSON body, directory, saved snapshot, and status in memory.
- Do not add or run tests unless the user asks; use type checking and production build as implementation checks.

## Review Focus

- Reopening an already-open note must activate its tab rather than create duplicates; validate by tracing sidebar action results into the tab map.
- Switching tabs during an in-flight save must not apply one tab’s response to another; capture tab key and document snapshot per request.
- A failed create-on-save must retain the draft’s client key, body, dirty dot, and retry path.
- Removing the directory selector must not silently move existing notes; preserve their folder path in tab state and save payload.
- Closing a dirty active tab must select the closest remaining tab and never discard without confirmation.

---

### Task 1: Add focused server actions for note loading and explicit create/update saves

**Files:**
- Modify: `web/src/routes/notes/+page.server.ts`

**Interfaces:**
- Produces `openNote` action: accepts a UUID `id`; returns `{ note: { id, title, body, folderPath, updatedAt } }` or a typed `fail` result.
- Updates `saveNote`: accepts an optional UUID `id`; with an ID updates the existing row, without one inserts a row and returns the generated ID and canonical note fields.

- [ ] Add the `openNote` action. Verify it selects only the requested note and returns an inline-safe error for invalid or missing IDs.
- [ ] Extend `saveNote` validation so both create and update use the existing title, ProseMirror document, body-size, and directory validation.
- [ ] Return the same canonical fields for create and update so the client can attach/refresh the tab snapshot.
- [ ] Run `pnpm web:check` and confirm there are no Svelte or TypeScript diagnostics.

### Task 2: Introduce per-tab draft and persisted-note state

**Files:**
- Modify: `web/src/routes/notes/+page.svelte`

**Interfaces:**
- `NoteTab`: `{ key: string; id: string | null; title: string; body: NoteDocument; folderPath: string | null; savedSnapshot: { title: string; body: NoteDocument; folderPath: string | null } | null; status: 'ready' | 'saving' | 'error'; error?: string }`.
- `isTabDirty(tab: NoteTab): boolean`: true when no saved snapshot exists or title/body/folder differs from it.
- `createDraft(folderPath: string | null): NoteTab`: returns a local draft named with the smallest positive unused `untitled (n)` value.

- [ ] Initialize one tab from `data.selectedNote` when the route has a selected note; otherwise initialize with no tabs.
- [ ] Add client-only `openNote(id)` that focuses an existing tab or posts to `?/openNote`, then creates a tab from the response. Do not navigate or send document/title edits to the server.
- [ ] Add draft creation and active-tab selection. New drafts start with `EMPTY_NOTE_DOCUMENT`, use the selected directory or `null`, and are dirty from creation.
- [ ] Route title, folder, and ProseKit changes only to the active tab. Ensure tab dirty state derives from the saved snapshot, not global page data.
- [ ] Run `pnpm web:check` and confirm no diagnostics.

### Task 3: Implement explicit save, create-on-first-save, and per-tab errors

**Files:**
- Modify: `web/src/routes/notes/+page.svelte`
- Modify: `web/src/routes/notes/+page.server.ts` (only if Task 1 response shape needs final alignment)

**Interfaces:**
- `saveTab(tabKey: string): Promise<boolean>`: posts a snapshot of the targeted tab; on success assigns the returned ID if new and updates only that tab’s saved snapshot; on failure retains its dirty state and error.

- [ ] Replace the autosave timer and `scheduleAutoSave` behavior with `saveTab` for the active tab.
- [ ] Add a Save action and bind Cmd/Ctrl+S to the active tab. Disable duplicate saves for the same tab while saving.
- [ ] On successful new-note save, assign the server ID to the same tab and update its sidebar summary without navigating.
- [ ] On failure, keep the tab dirty and show its inline retryable error. Verify concurrent saves for separate tabs cannot cross-update state.
- [ ] Run `pnpm web:check` and confirm no diagnostics.

### Task 4: Add tab strip, close/discard flow, and remove obsolete toolbar controls

**Files:**
- Modify: `web/src/routes/notes/+page.svelte`
- Modify: `web/src/lib/styles/notes.css`
- Modify: `web/src/lib/components/NoteDocumentEditor.svelte` (only if keying active editor lifecycle requires it)

**Interfaces:**
- `activateTab(key: string): void`: sets active tab without navigation.
- `closeTab(key: string): void`: closes clean tabs directly; confirms before closing dirty tabs; selects adjacent remaining tab or clears the active view.

- [ ] Add a horizontally scrollable tab strip with title, per-tab dirty dot, close button, and plus/new-tab control.
- [ ] Change sidebar note and directory links into actions that open/select tabs while retaining current search and folder filtering.
- [ ] Add empty-state creation through the same local draft path. New tab labels update when the active editor title changes.
- [ ] Preserve the closest adjacent tab when closing the active tab; do not remove a tab when the user cancels a discard confirmation.
- [ ] Remove the directory dropdown and “Unsaved”/autosave status UI from the editor toolbar. Retain save-in-progress, save-error, and retry feedback.
- [ ] Reduce the note title styling to the agreed smaller size and add responsive tab strip styles.
- [ ] Make delete-note remove the persisted row then close its tab; closing a local draft discards it after confirmation.
- [ ] Run `pnpm web:check` and confirm no diagnostics.

### Task 5: Verify integration and document behavior

**Files:**
- Modify: `web/docs/notes-api.md` only if client-facing persistence behavior needs documentation; otherwise no API doc change.

- [ ] Review the Notes UI for any remaining route navigation that would drop local tab state.
- [ ] Run `pnpm web:check` and confirm zero errors and warnings.
- [ ] Run `pnpm web:build` and confirm the production bundle completes.
- [ ] Run `git diff --check` and review the final diff for unintended changes.
- [ ] Record that browser visual inspection requires an authenticated session if local sign-in remains unavailable.
