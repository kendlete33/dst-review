# Web app styles

Start here for visual changes. These styles belong to the hosted app in `/web`.

## Where to change things

| File | Owns |
| --- | --- |
| `tokens.css` | All shared colours, typography, spacing, radii, sidebar/editor widths and transitions |
| `base.css` | Browser defaults, focus rings, selection, reduced motion and accessibility utilities |
| `components.css` | `.button`, `.field`, `.input`, `.notice`, `.count`, `.empty-state` and Markdown rendering |
| `tasks.css` | Task-page layout: heading, quick capture, toolbar and date/project groups |
| `notes.css` | Notes browse rail, writing surface, Markdown highlighting and responsive layout |
| `../components/AppShell.svelte` | Shared sidebar, navigation, account controls and mobile menu |
| `../components/TaskRow.svelte` | Task row columns, completion controls and mobile metadata |
| `../components/TaskEditor.svelte` | Right-side editor and its mobile full-screen layout |
| `../../routes/notes/+page.svelte` | Notes navigation, editing and reading interactions |

`routes/+layout.svelte` imports tokens → base → components once for every route. The tasks page imports `tasks.css`. Component-local styles stay scoped in Svelte.

The Notes page imports `notes.css`. Its editor font is `--font-editor` in `tokens.css` (Maple Mono when installed, then system monospace), while Markdown colours use the shared `--color-markdown-*` tokens. The editor colours Markdown source in place; Read switches to formatted Markdown without opening a second pane.

## Conventions

- Use semantic colour tokens, for example `var(--color-accent)` and `var(--color-muted)`, instead of new hex values. Change the palette in `tokens.css`.
- Reuse spacing tokens (`--space-1` through `--space-10`) and radius tokens for new components.
- Primary actions use `class="button button-primary"`; secondary actions use `class="button"`.
- Form controls live in a `.field` with a visible `<label>`. Standalone inputs can use `.input`.
- Status colours always accompany text or an icon. Red means overdue/urgent/error; amber means high priority; teal means action/selection.
- Keep layout rules near their owning component. Add to shared CSS only when a rule is reusable across screens.
- The app shell collapses at 760px. Task metadata stacks at 900px, including narrow desktop windows. Test both sides of each breakpoint.
- Third-party brand artwork (the Google sign-in mark) retains its official colours.

## Task behaviour

`../task-views.ts` owns pure date grouping, search, filtering and sorting. Due dates are calendar dates (`YYYY-MM-DD`), not local-time instants. Today includes overdue, today and the next seven days. Upcoming includes all dated open tasks, grouped by date and then week. All tasks and project views retain undated tasks. Inbox means no project.

Task rows show an urgency estimate and default to highest urgency first within each group. In-progress open tasks are promoted to the top of each list and sorted by urgency, regardless of the selected sort. The score follows the desktop model's weights for priority, due date, task age, notes, tags, project and the number of open tasks it unblocks. The sort menu still offers due date, priority and task name for other tasks.

View and project selection use URL parameters so links and browser history work. Search, priority filter and sort persist while navigating task views in the current page session. Recently completed shows the server's existing limit of 25 tasks.

Run `pnpm --filter dstask-web test`, `pnpm --filter dstask-web check` and `pnpm --filter dstask-web build` from the repository root. Browser verification should include desktop/mobile, keyboard focus, long titles, empty filters, completion/reopening, and preserved drafts after failed saves.

## Immediate task feedback

Quick capture and completion use `../optimistic-tasks.ts` to overlay pending work on server data. A pending new task appears in its matching views and is replaced after refresh. Completing a task moves it out of open views immediately and into Recently completed. Failed requests remove the overlay and show an error; task editing continues to wait for its save response.
