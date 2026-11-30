# ProseKit Notes Redesign

## Goal

Replace DSTask's Markdown source and preview modes with a polished ProseKit WYSIWYG notebook, backed by raw ProseMirror JSON, and simplify Notes navigation around a single-level directory and note tree.

## User-approved constraints

- Existing note bodies may be permanently discarded; no Markdown migration is required.
- Store editor documents as JSON and expose the raw JSON document through the Notes API.
- Notes mode should not display task views such as Today, Upcoming, All Tasks, Inbox, Projects, or Recently Completed.
- Phase 1 does not need wikilinks; they may be explored as a follow-up.
- Notes navigation should use a one-level directory structure and provide quick actions to create a note and a directory.

## Architecture and persistence

Use ProseKit with its Svelte integration directly in the existing SvelteKit application. ProseMirror JSON is the canonical note body. The notes table's body column becomes `jsonb` with a valid empty-document default; the note API accepts and returns the JSON object directly in `body`, without wrapping or translating the document. Note list responses remain lightweight and may provide a text preview derived from document text. The Notes API list's existing lightweight summaries remain summaries; fetching one note returns the raw JSON `body`.

The database migration deliberately clears all existing rows from `notes` before changing the column type, because existing content is explicitly disposable. It preserves directory rows and unrelated tables. Future schema evolution should version document nodes/extensions, and server validation should reject malformed/non-object JSON while allowing extension attributes to pass through.

## Editor experience

Use a single continuously editable WYSIWYG surface. Remove Write/Split/Read controls and the Markdown text editor/preview rendering path from standalone notes. Phase 1 provides paragraphs, headings, bold, italic, inline code, code blocks, bullet and ordered lists, task lists if supported by the selected ProseKit extension, blockquotes, horizontal rules, links, and slash-command insertion. Include keyboard shortcuts/input rules where ProseKit supplies them. Use the standard ProseKit Svelte extension/component packages and style the editor to match DSTask's current visual tokens. Preserve autosave status, explicit Cmd/Ctrl+S, note title, updated timestamp, and directory assignment.

Task-attached notes remain a separate plain Markdown field and are out of scope for this standalone Notes editor migration.

## Notes navigation

In Notes mode, render a dedicated navigation variant in the existing app shell. It retains the brand/account controls but replaces task navigation and priority-task content with the notebook tree. Show one All Notes entry, flat directory rows, and note rows grouped beneath their assigned directory (plus an Unfiled group). Do not nest directories. Provide a plus action for a new note and a clearly labeled create-directory action. Keep note search. Selecting a directory scopes the visible notes; selecting a note opens it in the main editor. On narrow screens, use the existing mobile navigation behavior with a tree drawer and a way back to the note.

Task mode retains its current task navigation unchanged.

## Wikilinks and deferred scope

No wikilink node, autocomplete, click-through, or backlinks are required for Phase 1. The new document schema should leave room for a custom internal-link node in a later phase. Phase 2 can add title-search suggestions, stable note-ID references, editor/render click behavior, backlinks, and rename/delete semantics. Do not store unresolved links as ordinary text once a structured-link phase is implemented.

## API and derived behavior

- Create and patch schemas accept `body` as a JSON object representing a ProseMirror document; omitted create body uses an empty valid document.
- Get/create/patch responses return that JSON object verbatim.
- Keep authentication, no-store headers, title validation, folder validation, and folder foreign-key behavior.
- Update word count, character count, note-list previews, search indexing, and any document text extraction to derive plain text from the JSON tree.
- Replace backlinks derived from Markdown `[[...]]` scans with no backlinks UI during Phase 1; revisit with wikilinks.
- Keep API behavior explicit when content is empty and validate document size/depth to protect requests and database writes.

## Failure and data safety behavior

Autosave remains debounced. Failed saves keep the local document in memory, show an error state, and allow retry; selecting another note must not silently discard a dirty document. Switching between notes flushes or awaits the pending save. Invalid API JSON returns a 400 response with a field-specific error. The destructive notes migration must be clearly named and documented as a one-time reset, and must not delete directories, task data, users, or unrelated rows.

## Acceptance criteria

1. Standalone notes persist and load as ProseMirror JSON; API clients read and write raw document objects.
2. Applying ProseKit formatting, slash commands, inline code, and code blocks works in the single Notes editor surface.
3. Autosave, save indication, title editing, search, folders, note creation/deletion, and note selection continue to work.
4. Notes mode contains no task-only navigation or priority rotator; task mode is unaffected.
5. The Notes tree has only one directory level, groups notes by directory/unfiled, and has discoverable note/directory creation actions.
6. The migration removes existing note rows and converts the body column to JSONB while preserving directories and all non-note data.
7. Wikilinks and backlinks are absent in Phase 1 and remain a clean follow-up.
