# Kandinsky Dstask Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build the approved painting-led sign-in and a coherent, restrained Dstask palette and type system.

**Architecture:** Keep authentication and routes intact. Add local artwork and font assets, change the shared Dstask tokens and a few focused components, and leave Workouts' dark styling isolated.

**Tech Stack:** SvelteKit, Svelte 5, CSS, static image and font assets.

**Spec:** `docs/superpowers/specs/2026-11-06-kandinsky-dstask-design.md`

## Global Constraints

- Brand remains `dstask`; no tagline.
- Use *Composition VIII* directly with credit; self-host Jost.
- Keep Workouts' established visual style.
- Preserve authentication behaviour and chosen project colours.

## Review Focus

- Sign-in on a narrow phone: art, title, and action remain visible without horizontal overflow.
- Workouts sign-in: retains its own identity and Google action.
- Task and notes content: controls, text, and semantic states retain legible contrast.
- Loading and error states: sign-in remains usable and clear.
- Font or image load failure: fallback still preserves reading order and sign-in.

---

### Task 1: Bundle artwork and typography

**Files:** Create `web/static/art/composition-viii.jpg`, `web/static/fonts/Jost-VF.ttf`, `web/static/art/README.md`, `web/static/fonts/OFL.txt`; modify `web/src/lib/styles/tokens.css`.

- [x] Copy the verified Commons image and Jost font/license into the static tree and record artwork source.
- [x] Define Jost display font and approved semantic colour tokens, with readable fallbacks.
- [x] Confirm asset types and sizes; run `pnpm web:check`.

### Task 2: Rebuild the Dstask sign-in

**Files:** Modify `web/src/routes/login/+page.svelte`.

- [x] Replace the Dstask sign-in composition with artwork, Jost brand title, clear sign-in button, and credit; omit slogan.
- [x] Preserve the Workouts branch and existing sign-in logic.
- [x] Check desktop and phone layouts, keyboard focus, loading, and error presentation.

### Task 3: Carry the identity into the workspace

**Files:** Modify `web/src/lib/components/AppShell.svelte`, `web/src/lib/styles/tasks.css`, `web/src/lib/styles/notes.css`, `web/src/lib/task-views.ts`, `web/static/favicon.svg`, and focused shared CSS as needed.

- [x] Apply Jost to wordmark, navigation, headings, buttons, and note titles; preserve dense body and mono content.
- [x] Add restrained geometric and colour cues to task, notes, and focus surfaces.
- [x] Refresh automatic project colours and favicon while preserving stored choices.
- [x] Run `pnpm web:check`, `pnpm web:build`, and targeted sign-in visual inspection at desktop and mobile widths.

### Task 4: Final verification

- [x] Review changed files against the spec and check no incidental Workouts restyling.
- [x] Inspect the sign-in at desktop/mobile sizes, correcting material issues once. Authenticated tasks and notes screens were unavailable locally.
- [x] Run `pnpm web:check` and `pnpm web:build` after the last change; report any remaining limits.

`web:check` still reports four pre-existing type errors in untouched workout exercise pages. The build and 71 active tests pass.
