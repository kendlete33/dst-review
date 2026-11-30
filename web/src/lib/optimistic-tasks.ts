import { parseQuickTask, type QuickTaskDefaults } from './task-input.ts';
import type { ViewTask } from './task-views.ts';

/** A local placeholder for quick capture, shown until the server returns the saved task. */
export function makeOptimisticTask(id: string, input: string, today: string, defaults: QuickTaskDefaults = {}): ViewTask | null {
 const parsed = parseQuickTask(input, today, defaults);
 if (parsed.error || !parsed.summary || parsed.summary.length > 500 || parsed.project.length > 100 || parsed.tags.length > 20) return null;
 return {
  id,
  summary: parsed.summary,
  project: parsed.project || null,
  priority: parsed.priority,
  dueAt: parsed.dueDate || null,
  tags: parsed.tags,
  description: null,
  completed: false,
  createdAt: new Date(),
  unblocksCount: 0
 };
}

/** Applies client-side pending changes without mutating server data. Remove an operation after refresh or failure. */
export function applyOptimisticTasks<T extends ViewTask>(
 serverOpen: T[], serverCompleted: T[], pendingCreates: ViewTask[], pendingCompletionIds: string[]
): { open: ViewTask[]; completed: ViewTask[] } {
 const completing = new Set(pendingCompletionIds);
 const newlyCompleted = serverOpen.filter(task => completing.has(task.id)).map(task => ({ ...task, completed: true }));
 return {
  open: [...pendingCreates, ...serverOpen.filter(task => !completing.has(task.id))],
  completed: [...newlyCompleted, ...serverCompleted]
 };
}
