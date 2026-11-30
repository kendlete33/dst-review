# Tabbed Notes and Explicit Save Design

## Goal

Let users keep several notes open in one Notes workspace, edit each independently, and save deliberately with clear per-tab unsaved indicators.

## Agreed behavior

- Notes open as tabs within the Notes workspace. Selecting a note in the sidebar focuses its existing tab or opens a tab for it; switching tabs preserves each note's in-memory title, ProseMirror JSON document, and directory assignment.
- A New tab action creates a local draft without writing a row to the database. Its initial title is `untitled (n)`, where `n` is the smallest positive integer not currently used by another open untitled draft. The title is editable in the note editor and tab label follows it.
- A small dot on a tab indicates that its content has not been saved. New drafts are dirty until their first successful save. Existing tabs become dirty when their title, JSON body, or directory differs from its saved snapshot.
- There is no autosave and no separate “Unsaved” status label. A Save button and Cmd/Ctrl+S save the active tab. Save failures remain visible and retryable; a failed save must not clear the tab's dirty dot.
- Closing a dirty tab asks for confirmation before discarding its changes. Closing a clean tab closes immediately. Closing the active tab selects the nearest remaining tab; when no tabs remain, show the notes empty state.
- The directory selector is removed from the note toolbar. New drafts inherit the currently selected sidebar directory or use Unfiled when All notes is selected. Existing notes keep their current directory; moving notes is not included in this feature.
- The note title is smaller than the current large display title. The sidebar file tree and search remain available.

## State and persistence

Each tab has a stable client key and stores a nullable database note ID, title, ProseMirror JSON body, directory path (nullable), last-saved snapshot, and save state. The active editor serializes document changes into its tab state. Inactive tabs do not mount an editor; their document snapshots remain in memory.

Existing notes are opened through a same-origin, authenticated page action that returns the note JSON body. This avoids loading every full note body into the initial page payload and avoids exposing the token-only agent API to the browser.

Saving an existing tab updates the current note using the existing save action. Saving a new draft creates its database row with its current title, JSON body, and directory, then attaches the returned ID to that tab. The server validates title, ProseMirror JSON, body limits, and directory exactly as for existing saves. A successful save updates the sidebar summary and saved snapshot. A failed save leaves the draft in its tab and leaves the dirty dot visible.

## UI structure

- Add a horizontal tab strip above the note editor. Each tab shows its title, an unsaved dot when dirty, and a close button. An adjacent plus control creates a new draft tab.
- The tab strip scrolls horizontally when needed and remains usable on narrow viewports.
- The editor toolbar retains save feedback or a Save action, but removes the directory selector and the standalone unsaved label.
- The empty state includes a New note action that creates the first local draft.

## Error handling and lifecycle

- Invalid or unavailable notes show an inline error and do not create a broken tab.
- Saving validates current values on the server; validation messages are shown beside the editor, and the tab remains dirty.
- A pending save disables duplicate saves for that tab. Switching tabs during a save is allowed because each save snapshots its own tab data.
- Closing a dirty tab requires explicit confirmation. Browser page unload protection is not part of this feature unless needed to prevent loss when leaving the Notes route.
- Deleting a persisted note removes its row and closes its tab after success. Deleting an unsaved draft simply closes it after the existing discard confirmation.

## Out of scope

- Autosave, cross-device draft persistence, tab restoration after refresh, tab reordering, pinning, and multi-window editing.
- Moving existing notes between directories.
- Changes to the JSONB document format, agent Notes API, or database schema.

## Acceptance criteria

1. Opening two sidebar notes creates two tabs; switching between them restores each note's independent edits without navigating away or losing state.
2. Reopening an already-open note focuses the existing tab rather than duplicating it.
3. New draft tabs receive unique `untitled (n)` titles among open drafts and display a dirty dot before first save.
4. Editing an existing note marks only its tab dirty. Cmd/Ctrl+S and Save persist that tab; successful save clears its dot, while failure leaves it dirty and exposes retry/error feedback.
5. Saving a new draft creates one database note and converts its tab to a persisted note without losing edits.
6. Closing a dirty tab prompts before discard; closing a clean tab does not prompt. Closing the active tab selects an adjacent tab or shows the empty state.
7. No content or title changes are sent to the server until an explicit save.
8. New drafts inherit the selected sidebar directory, otherwise remain unfiled. The editor toolbar has no directory dropdown.
9. The note title uses the agreed smaller visual size; sidebar search and flat directory navigation continue to work.
10. Task-attached notes and the Notes API continue to use their existing behavior and JSON format.
