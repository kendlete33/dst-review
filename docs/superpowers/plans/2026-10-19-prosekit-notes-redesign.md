# ProseKit Notes Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace standalone Markdown notes with a ProseKit WYSIWYG editor backed by raw ProseMirror JSON and a Notes-specific flat directory/file sidebar.

**Architecture:** Use ProseKit's Svelte integration in the existing SvelteKit app, persisting ProseMirror JSON in a JSONB body column and exposing that document object through the existing Notes API. Keep the current task shell for task routes and render a Notes navigation variant with a grouped flat tree; clear existing note rows in the migration as authorized.

**Tech Stack:** Svelte 5, SvelteKit, TypeScript, ProseKit, ProseMirror JSON, Drizzle ORM, Neon Postgres, Node test runner.

**Spec:** `docs/superpowers/specs/2026-10-19-prosekit-notes-redesign-design.md`

## Global Constraints

- Standalone note bodies are ProseMirror JSON objects stored in PostgreSQL `jsonb`.
- API body input/output is the raw JSON document object.
- Existing notes are disposable; migration clears rows in `notes` only.
- Phase 1 does not implement wikilinks or backlinks.
- Task-attached Markdown notes and task routes remain unchanged.
- Notes directories have one level; no nested paths are created or displayed.
- Notes mode omits task-only nav, projects, and priority task content.

## Review Focus

- Invalid, oversized, deeply nested, or malformed JSON bodies must receive validation errors before persistence.
- Empty documents must initialize and round-trip as a valid ProseMirror doc.
- Autosave failure and rapid note switching must not silently lose a dirty editor document.
- Clear migration must preserve directories, task records, and unrelated tables.
- Narrow viewport navigation must still let users select notes and return to the editor.

---

### Task 1: Define and validate ProseMirror document API shape

**Files:**
- Modify: `web/src/lib/server/notes-api.ts`
- Modify: `web/src/routes/api/v1/notes/+server.ts`
- Modify: `web/src/routes/api/v1/notes/[id]/+server.ts`
- Test: `web/tests/notes-api.test.ts`

**Interfaces:**
- `parseCreateNote(input)` accepts `{ title, body?: NodeJSON, folderPath? }` and defaults body to an empty ProseMirror doc.
- `parsePatchNote(input)` accepts a nonempty subset of `{ title, body: NodeJSON, folderPath }`.
- `extractPlainText(doc: NodeJSON): string` returns visible text recursively for preview/search/counts.

- [ ] Write tests for valid empty and populated ProseMirror documents, strict unknown request fields, malformed nodes, depth/size limits, and plain-text extraction.
- [ ] Run `pnpm --filter dstask-web test -- tests/notes-api.test.ts` and confirm the new expectations fail.
- [ ] Implement JSON document parsing and derived plain-text extraction with explicit node/depth/serialized-size bounds.
- [ ] Verify create/patch parsers and extraction tests pass.

### Task 2: Change notes persistence and reset existing note rows

**Files:**
- Modify: `web/src/lib/server/db/schema.ts`
- Create: generated migration under `web/drizzle/`
- Modify: `web/src/lib/server/db/README.md`
- Test: `web/tests/notes-db-migration.test.ts` (migration contract or fixture test)

**Interfaces:**
- `notes.body` is a JSONB document, non-null, defaulting to `{ type: "doc", content: [{ type: "paragraph" }] }`.
- Migration truncates/deletes rows in `notes` only, then changes `body` to JSONB; `note_folders` remains intact.

- [ ] Add a migration contract test that verifies destructive reset is limited to `notes`, JSONB type/default, and directory preservation.
- [ ] Run the focused migration contract test and confirm failure.
- [ ] Update Drizzle schema and generate the SQL migration when the configured workspace dependency tooling is available.
- [ ] Ensure SQL explicitly deletes existing `notes` rows before dropping/converting the text body and does not cascade to folders.
- [ ] Update DB setup documentation with the one-time note reset warning and verify migration metadata consistency.

### Task 3: Expose raw JSON in the Notes API and web loaders

**Files:**
- Modify: `web/src/routes/api/v1/notes/+server.ts`
- Modify: `web/src/routes/api/v1/notes/[id]/+server.ts`
- Modify: `web/src/routes/notes/+page.server.ts`
- Modify: `web/src/lib/server/notes-api.ts`
- Test: `web/tests/notes-api.test.ts`

**Interfaces:**
- List endpoint retains lightweight summaries with plain-text `preview` and folder metadata.
- Get/create/patch return `note.body` as the stored ProseMirror JSON object without encoding it as a string.
- Page loader returns selected note body as JSON and summaries with extracted plain text.

- [ ] Add API tests that assert raw object round-trips for create/get/patch and invalid body returns 400.
- [ ] Run focused tests and confirm new tests fail against the string-only schema.
- [ ] Wire `extractPlainText` into list previews, search summaries, word/character counts data as needed.
- [ ] Verify API and loader-facing tests pass.

### Task 4: Replace the Markdown modes with one ProseKit editor

**Files:**
- Modify: `web/package.json`
- Modify: `web/pnpm-lock.yaml` or workspace lockfile as applicable
- Create: `web/src/lib/components/NoteDocumentEditor.svelte`
- Modify: `web/src/routes/notes/+page.svelte`
- Modify: `web/src/lib/styles/notes.css`
- Remove or retire: `web/src/lib/components/MarkdownEditor.svelte` only if no other consumer remains
- Test: editor unit/integration tests under `web/tests/`

**Interfaces:**
- Editor props: `document: NodeJSON`, `onchange(document: NodeJSON)`, `onsave()`.
- Editor initializes from JSON, reports JSON transactions, supports empty content, and destroys ProseKit resources on unmount.
- Initial extension set: paragraphs, headings, bold, italic, inline code, code blocks, bullet/ordered/task lists where supported, blockquote, horizontal rule, links, slash menu, undo/redo, and placeholder.

- [ ] Add tests for initial JSON load, document updates emitting JSON, slash menu insertion, inline-code and code-block commands/input behavior, and unmount cleanup where test harness supports it.
- [ ] Run focused editor tests and confirm expected failures.
- [ ] Add ProseKit packages and build one Svelte editor component with the defined extension set and styling.
- [ ] Replace write/split/read branching with the single editor, retaining toolbar save status and Cmd/Ctrl+S.
- [ ] Remove the markdown renderer and old editor only from standalone Notes usage; retain task Markdown note behavior.
- [ ] Verify editor tests and type checks pass.

### Task 5: Preserve autosave and note switching with JSON documents

**Files:**
- Modify: `web/src/routes/notes/+page.svelte`
- Modify: `web/src/routes/notes/+page.server.ts`
- Test: `web/tests/notes-autosave.test.ts`

**Interfaces:**
- Dirty state compares serialized document JSON plus title and folder.
- Save form/API sends `body` as JSON, not a Markdown string.
- Switching notes flushes/awaits the current save before replacing editor state; errors keep the current document and expose retry.

- [ ] Add tests for debounced saves, explicit save, failed save retry state, and note switch while dirty.
- [ ] Run focused tests and confirm failures before implementation.
- [ ] Update dirty tracking, JSON form serialization, list preview, character/word counts, and save response reconciliation.
- [ ] Verify save behavior tests pass.

### Task 6: Add Notes-specific shell and flat directory/file tree

**Files:**
- Modify: `web/src/lib/components/AppShell.svelte`
- Modify: `web/src/routes/notes/+page.svelte`
- Modify: `web/src/routes/notes/+page.server.ts`
- Modify: `web/src/lib/styles/notes.css`
- Modify: `web/src/lib/server/notes-api.ts` (flat directory validation if shared)
- Test: `web/tests/note-folders.test.ts`

**Interfaces:**
- `AppShell` accepts `mode: 'tasks' | 'notes'`; default is `tasks` for current callers.
- Notes mode renders brand/account plus a dedicated notes pane and excludes task nav, project nav, completed link, and priority rotator.
- Directory path is a single name (no slash); UI tree has All Notes, flat directory groups, Unfiled group, and note rows.

- [ ] Add tests for rejecting nested directory creation/assignment and grouping notes by directory/unfiled.
- [ ] Add a shell rendering test/DOM assertion that Notes mode omits task-only navigation while task mode retains it.
- [ ] Run focused tests and confirm failures.
- [ ] Implement mode-specific shell composition and one-level grouped tree with `+` new-note and create-directory actions.
- [ ] Preserve search, note selection, delete/create actions, desktop tree collapse, and mobile drawer/back behavior.
- [ ] Verify focused tests and responsive/type checks pass.

### Task 7: Remove Phase 1 Markdown-only notebook behavior and update docs

**Files:**
- Modify: `web/src/lib/render-markdown.ts` only if no task-note consumer depends on it
- Modify: `web/src/routes/notes/+page.svelte`
- Modify: `web/src/routes/notes/+page.server.ts`
- Modify: `web/docs/notes-api.md`
- Modify: `web/README.md`
- Modify: `web/src/lib/server/db/README.md`

**Interfaces:**
- Notes API documentation shows `body` as a JSON document object.
- Notes UI has one editor surface and no Markdown read/split preview, backlinks panel, or wikilink promises.
- Task Markdown rendering stays available for task-attached notes.

- [ ] Update docs and endpoint examples with raw JSON request/response examples.
- [ ] Remove obsolete standalone-note Markdown modes/backlink descriptions without removing task Markdown support.
- [ ] Run full `pnpm --filter dstask-web test` and `pnpm --filter dstask-web check`.
- [ ] Review migration SQL, API shape, editor package licenses/dependencies, and task-route regressions.
